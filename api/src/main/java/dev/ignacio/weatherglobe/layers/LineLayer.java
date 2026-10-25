package dev.ignacio.weatherglobe.layers;

import java.util.List;

/** Trazados sobre el globo: cables submarinos. */
public record LineLayer(LayerInfo info, List<GeoLine> lines) implements Layer {

    /**
     * @param paths tramos del trazado; cada tramo es una lista de pares [lon, lat] (orden GeoJSON)
     * @param color color hexadecimal "#rrggbb", ya validado
     */
    public record GeoLine(String id, String name, String color, List<double[][]> paths) {
    }

    @Override
    public int size() {
        return lines.size();
    }
}
