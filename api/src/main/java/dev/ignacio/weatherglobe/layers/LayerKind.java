package dev.ignacio.weatherglobe.layers;

/** Forma de los datos de una capa; el frontend elige cómo dibujarla según esto. */
public enum LayerKind {
    POINTS(PointLayer.class),
    COUNTRIES(CountryLayer.class),
    LINES(LineLayer.class),
    COMPANIES(CompanyLayer.class);

    // Clase concreta para leer de disco una copia guardada: el JSON no dice de qué tipo es.
    private final Class<? extends Layer> type;

    LayerKind(Class<? extends Layer> type) {
        this.type = type;
    }

    public Class<? extends Layer> type() {
        return type;
    }
}
