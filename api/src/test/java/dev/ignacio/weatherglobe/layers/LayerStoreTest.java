package dev.ignacio.weatherglobe.layers;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.web.client.ResourceAccessException;

import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;

import tools.jackson.databind.json.JsonMapper;

class LayerStoreTest {

    private static final Instant T0 = Instant.parse("2026-10-25T12:00:00Z");
    private static final Duration MAX_AGE = Duration.ofHours(24);

    @TempDir
    Path dir;

    private final LayerCatalog catalog = mock(LayerCatalog.class);
    private final Clock clock = mock(Clock.class);
    private final AtomicReference<Instant> now = new AtomicReference<>(T0);

    LayerStoreTest() {
        when(clock.instant()).thenAnswer(inv -> now.get());
    }

    private LayerStore newStore() {
        return new LayerStore(catalog, new LayerSnapshotFiles(dir, JsonMapper.builder().build()), clock, MAX_AGE);
    }

    private static PointLayer aiLayer(int size, Instant fetchedAt) {
        GeoPoint point = new GeoPoint("I1", "Uni", "ES", 40.4, -3.7, 1);
        return new PointLayer(LayerInfo.of(LayerId.AI_RESEARCH, fetchedAt), Collections.nCopies(size, point));
    }

    @Test
    void failedRefreshKeepsThePreviousSnapshot() {
        PointLayer good = aiLayer(LayerId.AI_RESEARCH.minItems(), T0);
        when(catalog.fetch(LayerId.AI_RESEARCH))
                .thenReturn(good)
                .thenThrow(new ResourceAccessException("Open-Meteo down"));
        LayerStore store = newStore();

        store.refresh(LayerId.AI_RESEARCH);
        store.refresh(LayerId.AI_RESEARCH);

        assertSame(good, store.get(LayerId.AI_RESEARCH).orElseThrow());
    }

    @Test
    void suspiciouslySmallLayerIsRejected() {
        PointLayer good = aiLayer(LayerId.AI_RESEARCH.minItems(), T0);
        when(catalog.fetch(LayerId.AI_RESEARCH))
                .thenReturn(good)
                .thenReturn(aiLayer(3, T0.plusSeconds(60)));
        LayerStore store = newStore();

        store.refresh(LayerId.AI_RESEARCH);
        store.refresh(LayerId.AI_RESEARCH);

        assertSame(good, store.get(LayerId.AI_RESEARCH).orElseThrow());
    }

    @Test
    void freshLayersAreNotDownloadedAgain() {
        for (LayerId id : LayerId.values()) {
            when(catalog.fetch(id)).thenThrow(new ResourceAccessException("offline"));
        }
        // doReturn y no when(): when(catalog.fetch(...)) llamaría al stub anterior, que lanza.
        doReturn(aiLayer(LayerId.AI_RESEARCH.minItems(), T0)).when(catalog).fetch(LayerId.AI_RESEARCH);
        LayerStore store = newStore();

        store.refreshStale();
        now.set(T0.plus(MAX_AGE).minusSeconds(1));
        store.refreshStale();

        verify(catalog, times(1)).fetch(LayerId.AI_RESEARCH);
        // Las que fallaron no tienen copia: se reintentan en cada comprobación.
        verify(catalog, times(2)).fetch(LayerId.DATACENTERS);
    }

    @Test
    void staleLayersAreDownloadedAgain() {
        when(catalog.fetch(any())).thenThrow(new ResourceAccessException("offline"));
        doReturn(aiLayer(LayerId.AI_RESEARCH.minItems(), T0)).when(catalog).fetch(LayerId.AI_RESEARCH);
        LayerStore store = newStore();

        store.refreshStale();
        now.set(T0.plus(MAX_AGE));
        store.refreshStale();

        verify(catalog, times(2)).fetch(LayerId.AI_RESEARCH);
    }

    @Test
    void snapshotsSurviveARestartWithoutNetwork() {
        when(catalog.fetch(LayerId.AI_RESEARCH)).thenReturn(aiLayer(LayerId.AI_RESEARCH.minItems(), T0));
        newStore().refresh(LayerId.AI_RESEARCH);

        LayerCatalog offline = mock(LayerCatalog.class);
        LayerStore restarted = new LayerStore(offline, new LayerSnapshotFiles(dir, JsonMapper.builder().build()), clock, MAX_AGE);

        assertTrue(restarted.get(LayerId.AI_RESEARCH).isPresent());
        assertEquals(T0, restarted.get(LayerId.AI_RESEARCH).orElseThrow().info().fetchedAt());
        verify(offline, never()).fetch(any());
    }

    @Test
    void apiKeyIsRedactedFromLogs() {
        assertEquals("I/O error on GET https://api.openalex.org/works?filter=x&api_key=***",
                LayerStore.redact("I/O error on GET https://api.openalex.org/works?filter=x&api_key=abc123"));
    }
}
