package dev.ignacio.weatherglobe.layers;

import java.time.Instant;

/**
 * Metadatos que acompañan a cada capa. attribution y note van al frontend porque mostrar la
 * fuente es obligatorio en algunas licencias (World Bank es CC BY) y la calidad del dato importa.
 */
public record LayerInfo(
        String id,
        LayerKind kind,
        String title,
        String metric,
        String attribution,
        String note,
        Instant fetchedAt) {

    public static LayerInfo of(LayerId id, Instant fetchedAt) {
        return new LayerInfo(id.slug(), id.kind(), id.title(), id.metric(), id.attribution(), id.note(), fetchedAt);
    }
}
