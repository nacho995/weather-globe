package dev.ignacio.weatherglobe.weather;

/**
 * una celda de 0.1 grados latitud longitud grid. Usado como la cache key
 * para que aparezca exactamente el mismo punto se utiliza integer indices y floating no puede prometer eso
 */
public record GeoCell (int latIndex, int lonIndex) {
    static final int CELLS_PER_DEGREE = 10;

    public static GeoCell of(double lat, double lon) {
        int lonIndex = (int) Math.round(lon * CELLS_PER_DEGREE);
        // 180 y -180 son el mismo meridiano (el antimeridiano): una sola celda, no dos.
        if (lonIndex == 180 * CELLS_PER_DEGREE) {
            lonIndex = -lonIndex;
        }
        return new GeoCell((int) Math.round(lat * CELLS_PER_DEGREE), lonIndex);
    }
    //dividiendo (404 / 10.0 = 40.4) redondea al double mas cercano
    public double centerLat() {
        return latIndex / (double) CELLS_PER_DEGREE;
    }
    public double centerLon() {
        return lonIndex / (double) CELLS_PER_DEGREE;
    }
}
