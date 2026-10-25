package dev.ignacio.weatherglobe.layers;

import java.util.List;

/** Puntos sobre el globo: instituciones, empresas, centros de datos. */
public record PointLayer(LayerInfo info, List<GeoPoint> points) implements Layer {

    /**
     * @param value la magnitud de la métrica de la capa (trabajos, empleados, redes); el frontend la
     *              usa para la altura o el tamaño del punto
     */
    public record GeoPoint(String id, String name, String countryCode, double lat, double lon, double value) {
    }

    @Override
    public int size() {
        return points.size();
    }
}
