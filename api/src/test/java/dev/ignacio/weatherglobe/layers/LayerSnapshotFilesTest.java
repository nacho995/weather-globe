package dev.ignacio.weatherglobe.layers;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import dev.ignacio.weatherglobe.layers.CountryLayer.CountryValue;
import dev.ignacio.weatherglobe.layers.LineLayer.GeoLine;
import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;

import tools.jackson.databind.json.JsonMapper;

class LayerSnapshotFilesTest {

    private static final Instant T0 = Instant.parse("2026-10-25T12:00:00Z");

    @TempDir
    Path dir;

    @Test
    void roundTripsEveryKindOfLayer() {
        var files = new LayerSnapshotFiles(dir, JsonMapper.builder().build());
        var points = new PointLayer(LayerInfo.of(LayerId.AI_RESEARCH, T0),
                List.of(new GeoPoint("I1", "Uni", "ES", 40.4, -3.7, 12)));
        var countries = new CountryLayer(LayerInfo.of(LayerId.RND_SPENDING, T0),
                List.of(new CountryValue("ESP", "Spain", 1.49, 2023)));
        var lines = new LineLayer(LayerInfo.of(LayerId.SUBMARINE_CABLES, T0),
                List.of(new GeoLine("marea", "MAREA", "#ff0000", new ArrayList<>(List.<double[][]>of(new double[][] {{1, 2}, {3, 4}})))));

        files.save(LayerId.AI_RESEARCH, points);
        files.save(LayerId.RND_SPENDING, countries);
        files.save(LayerId.SUBMARINE_CABLES, lines);
        Map<LayerId, Layer> loaded = files.loadAll();

        assertEquals(points, loaded.get(LayerId.AI_RESEARCH));
        assertEquals(countries, loaded.get(LayerId.RND_SPENDING));
        LineLayer loadedLines = (LineLayer) loaded.get(LayerId.SUBMARINE_CABLES);
        assertEquals(T0, loadedLines.info().fetchedAt());
        assertArrayEquals(new double[] {3, 4}, loadedLines.lines().get(0).paths().get(0)[1]);
    }

    @Test
    void corruptSnapshotIsIgnoredInsteadOfBreakingStartup() throws Exception {
        Files.writeString(dir.resolve("ai-research.json"), "{\"info\": {\"id\": \"ai-res");

        Map<LayerId, Layer> loaded = new LayerSnapshotFiles(dir, JsonMapper.builder().build()).loadAll();

        assertFalse(loaded.containsKey(LayerId.AI_RESEARCH));
    }

    @Test
    void snapshotUnderTheWrongNameIsIgnored() {
        var files = new LayerSnapshotFiles(dir, JsonMapper.builder().build());
        var points = new PointLayer(LayerInfo.of(LayerId.AI_RESEARCH, T0), List.of());
        files.save(LayerId.DATACENTERS, points);

        assertFalse(files.loadAll().containsKey(LayerId.DATACENTERS));
    }
}
