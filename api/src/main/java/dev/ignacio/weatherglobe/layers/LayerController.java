package dev.ignacio.weatherglobe.layers;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/layers")
public class LayerController {

    private final LayerStore store;

    public LayerController(LayerStore store) {
        this.store = store;
    }

    /** Catálogo para el menú del frontend: todas las capas, cargadas o no. */
    @GetMapping
    public List<LayerSummary> catalog() {
        return Arrays.stream(LayerId.values())
                .map(id -> LayerSummary.of(id, store.get(id).orElse(null)))
                .toList();
    }

    /** GET /api/layers/ai-research */
    @GetMapping("/{slug}")
    public ResponseEntity<Layer> layer(@PathVariable String slug, WebRequest request) {
        LayerId id = LayerId.fromSlug(slug)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown layer"));
        Layer layer = store.get(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Layer not loaded yet"));

        // El ETag cambia solo cuando cambia la copia. Si el navegador ya la tiene, 304 sin cuerpo:
        // la capa de cables pesa cientos de KB y así no se reenvía.
        // Débil (W/): Tomcat no comprime respuestas con ETag fuerte, porque este promete los mismos
        // bytes y la versión gzip no lo es. Probado: con ETag fuerte salían 580 KB sin comprimir.
        String etag = "W/\"" + id.slug() + "-" + layer.info().fetchedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) {
            return null;
        }
        return ResponseEntity.ok()
                .eTag(etag)
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)))
                .body(layer);
    }

    public record LayerSummary(String id, LayerKind kind, String title, String metric, String attribution,
                               String note, boolean loaded, Instant fetchedAt, int items) {

        static LayerSummary of(LayerId id, Layer layer) {
            return new LayerSummary(id.slug(), id.kind(), id.title(), id.metric(), id.attribution(), id.note(),
                    layer != null, layer == null ? null : layer.info().fetchedAt(), layer == null ? 0 : layer.size());
        }
    }
}
