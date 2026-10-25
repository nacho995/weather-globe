package dev.ignacio.weatherglobe.layers.sources;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import dev.ignacio.weatherglobe.common.HttpClients;
import dev.ignacio.weatherglobe.layers.CountryLayer.CountryValue;
import dev.ignacio.weatherglobe.layers.ThirdPartyData;

import tools.jackson.databind.JsonNode;

/**
 * Último valor disponible de un indicador del World Bank para cada país.
 *
 * Se lee como JsonNode porque la respuesta es un array heterogéneo [metadatos, filas] que
 * no encaja en un record.
 */
@Component
public class WorldBankClient {

    // Hay ~266 entradas entre países y agregados: con 400 cabe todo en una página.
    static final int PER_PAGE = 400;
    private static final Pattern ISO3 = Pattern.compile("[A-Z]{3}");

    private final RestClient http;

    @Autowired
    public WorldBankClient(@Value("${worldbank.base-url}") String baseUrl,
                           @Value("${layers.user-agent}") String userAgent) {
        this(HttpClients.restClient(baseUrl, Duration.ofSeconds(5), Duration.ofSeconds(30), userAgent).build());
    }

    WorldBankClient(RestClient http) {
        this.http = http;
    }

    /**
     * @param indicator código del indicador, p. ej. "GB.XPD.RSDV.GD.ZS"
     * @param minYear   se descartan datos más antiguos: el "último valor" de algún país es de 1997
     */
    public List<CountryValue> latestValues(String indicator, int minYear) {
        Set<String> aggregates = aggregateCodes();
        JsonNode rows = rowsOf(http.get()
                .uri(uri -> uri.path("/v2/country/all/indicator/{indicator}")
                        .queryParam("format", "json")
                        .queryParam("mrnev", 1)          // most recent non-empty value
                        .queryParam("per_page", PER_PAGE)
                        .build(indicator))
                .retrieve()
                .body(JsonNode.class));

        List<CountryValue> values = new ArrayList<>();
        for (JsonNode row : rows) {
            // Se compara por ISO3: country.id viene en ISO2 y el listado de agregados en ISO3.
            // Comparando country.id no se filtraba ningún agregado (error real, pillado probando).
            String iso3 = row.path("countryiso3code").asString("");
            JsonNode value = row.path("value");
            int year = parseYear(row.path("date").asString(""));
            if (!ISO3.matcher(iso3).matches() || aggregates.contains(iso3) || !value.isNumber() || year < minYear) {
                continue;
            }
            values.add(new CountryValue(iso3, ThirdPartyData.cleanText(row.path("country").path("value").asString("")),
                    value.asDouble(), year));
        }
        return values;
    }

    /** Códigos ISO3 de las regiones y grupos ("Euro area", "High income"...), que no son países. */
    private Set<String> aggregateCodes() {
        JsonNode rows = rowsOf(http.get()
                .uri(uri -> uri.path("/v2/country")
                        .queryParam("format", "json")
                        .queryParam("per_page", PER_PAGE)
                        .build())
                .retrieve()
                .body(JsonNode.class));
        Set<String> aggregates = new HashSet<>();
        for (JsonNode country : rows) {
            if ("Aggregates".equals(country.path("region").path("value").asString("").strip())) {
                aggregates.add(country.path("id").asString(""));
            }
        }
        if (aggregates.isEmpty()) {
            // Sin esta lista, las regiones se colarían como si fueran países.
            throw new RestClientException("World Bank country list has no aggregates");
        }
        return aggregates;
    }

    private static JsonNode rowsOf(JsonNode body) {
        if (body == null || !body.isArray() || body.size() < 2 || !body.get(1).isArray()) {
            throw new RestClientException("Unexpected World Bank response shape");
        }
        // Si algún día no cabe en una página, mejor fallar que recortar datos sin avisar.
        if (body.get(0).path("pages").asInt(0) != 1) {
            throw new RestClientException("World Bank response is paginated; raise PER_PAGE");
        }
        return body.get(1);
    }

    private static int parseYear(String date) {
        try {
            return Integer.parseInt(date);
        } catch (NumberFormatException e) {
            return Integer.MIN_VALUE;
        }
    }
}
