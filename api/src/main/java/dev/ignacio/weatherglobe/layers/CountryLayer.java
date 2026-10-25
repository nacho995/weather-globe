package dev.ignacio.weatherglobe.layers;

import java.util.List;

/** Un valor por país, para colorear el mapa. */
public record CountryLayer(LayerInfo info, List<CountryValue> countries) implements Layer {

    /**
     * @param iso3 código ISO 3166-1 alfa-3 ("ESP"); es el que traen los GeoJSON de fronteras
     * @param year año del dato: cada país puede tener su último dato en un año distinto
     */
    public record CountryValue(String iso3, String name, double value, int year) {
    }

    @Override
    public int size() {
        return countries.size();
    }
}
