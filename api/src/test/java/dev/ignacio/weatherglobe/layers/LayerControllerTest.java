package dev.ignacio.weatherglobe.layers;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;

@WebMvcTest(LayerController.class)
class LayerControllerTest {

    private static final PointLayer AI = new PointLayer(
            LayerInfo.of(LayerId.AI_RESEARCH, Instant.parse("2026-10-25T12:00:00Z")),
            List.of(new GeoPoint("I99065089", "Tsinghua University", "CN", 39.9075, 116.3972, 106)));

    @Autowired
    MockMvc mvc;

    @MockitoBean
    LayerStore store;

    @Test
    void servesALoadedLayerWithCachingHeaders() throws Exception {
        when(store.get(LayerId.AI_RESEARCH)).thenReturn(Optional.of(AI));

        mvc.perform(get("/api/layers/ai-research"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.kind").value("POINTS"))
                .andExpect(jsonPath("$.info.attribution").value("OpenAlex (CC0)"))
                .andExpect(jsonPath("$.points[0].name").value("Tsinghua University"))
                .andExpect(header().string("Cache-Control", "max-age=3600"))
                .andExpect(header().exists("ETag"));
    }

    @Test
    void returns304WhenTheClientAlreadyHasThisVersion() throws Exception {
        when(store.get(LayerId.AI_RESEARCH)).thenReturn(Optional.of(AI));
        String etag = mvc.perform(get("/api/layers/ai-research")).andReturn().getResponse().getHeader("ETag");

        mvc.perform(get("/api/layers/ai-research").header("If-None-Match", etag))
                .andExpect(status().isNotModified());
    }

    @Test
    void unknownLayerIs404() throws Exception {
        mvc.perform(get("/api/layers/passwords")).andExpect(status().isNotFound());
        mvc.perform(get("/api/layers/AI-RESEARCH")).andExpect(status().isNotFound());
    }

    @Test
    void layerNotLoadedYetIs503() throws Exception {
        when(store.get(LayerId.DATACENTERS)).thenReturn(Optional.empty());

        mvc.perform(get("/api/layers/datacenters")).andExpect(status().isServiceUnavailable());
    }

    @Test
    void catalogListsEveryLayerWithItsLoadState() throws Exception {
        when(store.get(LayerId.AI_RESEARCH)).thenReturn(Optional.of(AI));
        when(store.get(LayerId.DATACENTERS)).thenReturn(Optional.empty());

        mvc.perform(get("/api/layers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(LayerId.values().length))
                .andExpect(jsonPath("$[0].id").value("ai-research"))
                .andExpect(jsonPath("$[0].loaded").value(true))
                .andExpect(jsonPath("$[0].items").value(1));
    }
}
