package dev.ignacio.weatherglobe.layers.sources;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import dev.ignacio.weatherglobe.common.HttpClients;
import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;
import dev.ignacio.weatherglobe.layers.ThirdPartyData;

/**
 * Empresas de software y tecnología con sede y nº de empleados, vía SPARQL sobre Wikidata.
 *
 * Es la fuente más débil: la edita cualquiera. Defensas: valores "truthy" (wdt:, el de mejor
 * rango, normalmente el actual), sin empresas disueltas, límite de cordura en empleados y una
 * lista de exclusión configurable para la basura conocida.
 */
@Component
public class WikidataClient {

    // La mayor empresa del mundo por plantilla ronda los 2,3 millones: más que esto es un error.
    static final double MAX_PLAUSIBLE_EMPLOYEES = 3_000_000;
    private static final MediaType SPARQL_JSON = MediaType.parseMediaType("application/sparql-results+json");
    private static final Pattern ENTITY_URL = Pattern.compile("http://www\\.wikidata\\.org/entity/(Q\\d+)");
    private static final Pattern BARE_QID = Pattern.compile("Q\\d+");
    // Solo coordenadas terrestres: las de otros astros llevan delante la URI del astro y no casan.
    private static final Pattern WKT_POINT = Pattern.compile("Point\\((\\S+) (\\S+)\\)");

    // Q1058914 = software company, Q18388277 = technology company (sin esta faltan Google o Apple).
    static final String QUERY = """
            SELECT ?co ?coLabel (MAX(?emp) AS ?employees) (SAMPLE(?coord) AS ?hqCoord) (SAMPLE(?cc) AS ?countryCode)
            WHERE {
              VALUES ?cls { wd:Q1058914 wd:Q18388277 }
              ?co wdt:P31 ?cls; wdt:P1128 ?emp; wdt:P159 ?hq.
              ?hq wdt:P625 ?coord.
              OPTIONAL { ?co wdt:P17 ?country. ?country wdt:P297 ?cc. }
              FILTER NOT EXISTS { ?co wdt:P576 ?dissolved }
              SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
            }
            GROUP BY ?co ?coLabel
            ORDER BY DESC(?employees)
            LIMIT 300
            """;

    private final RestClient http;
    private final Set<String> excluded;

    @Autowired
    public WikidataClient(@Value("${wikidata.base-url}") String baseUrl,
                          @Value("${wikidata.exclude}") Set<String> excluded,
                          @Value("${layers.user-agent}") String userAgent) {
        this(HttpClients.restClient(baseUrl, Duration.ofSeconds(5), Duration.ofSeconds(60), userAgent).build(), excluded);
    }

    WikidataClient(RestClient http, Set<String> excluded) {
        this.http = http;
        this.excluded = Set.copyOf(excluded);
    }

    public List<GeoPoint> softwareCompanies() {
        // POST y no GET: Spring interpreta las llaves { } de la consulta como variables de la
        // plantilla de la URL. En el cuerpo de un formulario no hay plantilla que valga.
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("query", QUERY);
        SparqlResponse response = http.post()
                .uri("/sparql")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .accept(SPARQL_JSON)
                .body(form)
                .retrieve()
                .body(SparqlResponse.class);
        if (response == null || response.results() == null || response.results().bindings() == null) {
            throw new RestClientException("Wikidata returned no results");
        }

        List<GeoPoint> points = new ArrayList<>();
        for (Map<String, Binding> row : response.results().bindings()) {
            toPoint(row).ifPresent(points::add);
        }
        return points;
    }

    private Optional<GeoPoint> toPoint(Map<String, Binding> row) {
        Matcher entity = ENTITY_URL.matcher(value(row, "co"));
        Matcher point = WKT_POINT.matcher(value(row, "hqCoord"));
        String name = ThirdPartyData.cleanText(value(row, "coLabel"));
        // Sin etiqueta en inglés, Wikidata devuelve el propio id ("Q188273") como nombre.
        if (!entity.matches() || !point.matches() || excluded.contains(entity.group(1))
                || name.isEmpty() || BARE_QID.matcher(name).matches()) {
            return Optional.empty();
        }
        try {
            double lon = Double.parseDouble(point.group(1));
            double lat = Double.parseDouble(point.group(2));
            double employees = Double.parseDouble(value(row, "employees"));
            if (!ThirdPartyData.isValidCoordinate(lat, lon) || !(employees > 0 && employees <= MAX_PLAUSIBLE_EMPLOYEES)) {
                return Optional.empty();
            }
            return Optional.of(new GeoPoint(entity.group(1), name, ThirdPartyData.cleanText(value(row, "countryCode")),
                    ThirdPartyData.round4(lat), ThirdPartyData.round4(lon), employees));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static String value(Map<String, Binding> row, String variable) {
        Binding binding = row.get(variable);
        return binding == null || binding.value() == null ? "" : binding.value();
    }

    record SparqlResponse(Results results) {
    }

    record Results(List<Map<String, Binding>> bindings) {
    }

    record Binding(String value) {
    }
}
