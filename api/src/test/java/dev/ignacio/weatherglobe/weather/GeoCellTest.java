package dev.ignacio.weatherglobe.weather;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import org.junit.jupiter.api.Test;

class GeoCellTest {

    @Test
    void nearbyPointsShareACell() {
        assertEquals(GeoCell.of(40.42, -3.70), GeoCell.of(40.44, -3.71));
    }

    @Test
    void pointsInDifferentCellsDiffer() {
        assertNotEquals(GeoCell.of(40.42, -3.70), GeoCell.of(40.46, -3.70));
    }

    @Test
    void antimeridianIsASingleCell() {
        assertEquals(GeoCell.of(0, 180), GeoCell.of(0, -180));
    }
}
