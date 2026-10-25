package dev.ignacio.weatherglobe.layers.sources;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriBuilder;

import com.fasterxml.jackson.annotation.JsonProperty;

import dev.ignacio.weatherglobe.common.HttpClients;
import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;
import dev.ignacio.weatherglobe.layers.ThirdPartyData;

/**
 * Instituciones que más publican en un área, según OpenAlex.
 *
 * Dos pasos: (1) agrupar trabajos por institución y contar, (2) pedir la ubicación de esas
 * instituciones por lotes. Se filtra por "topics" y no por "concepts": con concepts, el
 * "líder mundial en IA" era un instituto de fusión nuclear (probado en octubre de 2026).
 */
@Component
public class OpenAlexClient {

    static final int MIN_CITATIONS = 50;
    // OpenAlex no acepta más de 100 valores en un filtro OR.
    static final int MAX_IDS_PER_REQUEST = 100;
    private static final int MAX_GROUPS = 200;
    private static final Pattern INSTITUTION_URL = Pattern.compile("https://openalex\\.org/(I\\d+)");

    private final RestClient http;
    private final String apiKey;

    @Autowired
    public OpenAlexClient(@Value("${openalex.base-url}") String baseUrl,
                          @Value("${openalex.api-key}") String apiKey,
                          @Value("${layers.user-agent}") String userAgent) {
        // Timeouts largos: esto corre en segundo plano, nadie está esperando la respuesta.
        this(HttpClients.restClient(baseUrl, Duration.ofSeconds(5), Duration.ofSeconds(30), userAgent).build(), apiKey);
    }

    OpenAlexClient(RestClient http, String apiKey) {
        this.http = http;
        this.apiKey = apiKey == null ? "" : apiKey.strip();
    }

    /**
     * Las (hasta) 200 instituciones con más trabajos muy citados que cumplen topicFilter.
     *
     * @param topicFilter   filtro OpenAlex, p. ej. "primary_topic.subfield.id:1702" (IA)
     * @param educationOnly true para quedarse solo con universidades
     * @return puntos ordenados de más a menos trabajos; las instituciones sin ubicación se descartan
     */
    public List<GeoPoint> topInstitutions(String topicFilter, LocalDate since, boolean educationOnly) {
        String filter = topicFilter + ",from_publication_date:" + since + ",cited_by_count:>" + MIN_CITATIONS;
        GroupResponse groups = http.get()
                .uri(uri -> withApiKey(uri.path("/works")
                        .queryParam("filter", filter)
                        .queryParam("group_by", "authorships.institutions.id")
                        .queryParam("per_page", MAX_GROUPS))
                        .build())
                .retrieve()
                .body(GroupResponse.class);
        if (groups == null || groups.groups() == null) {
            throw new RestClientException("OpenAlex returned no groups");
        }

        // LinkedHashMap: id -> nº de trabajos, conservando el orden del ranking.
        Map<String, Long> worksByInstitution = new LinkedHashMap<>();
        for (Group group : groups.groups()) {
            // Estos ids van a la URL de la siguiente petición: solo pasan los que tienen la forma esperada.
            Matcher id = INSTITUTION_URL.matcher(group.key() == null ? "" : group.key());
            if (id.matches()) {
                worksByInstitution.put(id.group(1), group.count());
            }
        }

        List<GeoPoint> points = new ArrayList<>();
        List<String> ids = new ArrayList<>(worksByInstitution.keySet());
        for (int from = 0; from < ids.size(); from += MAX_IDS_PER_REQUEST) {
            List<String> batch = ids.subList(from, Math.min(from + MAX_IDS_PER_REQUEST, ids.size()));
            for (Institution institution : fetchInstitutions(batch)) {
                toPoint(institution, worksByInstitution, educationOnly).ifPresent(points::add);
            }
        }
        points.sort(Comparator.comparingDouble(GeoPoint::value).reversed());
        return points;
    }

    private List<Institution> fetchInstitutions(List<String> ids) {
        InstitutionsResponse page = http.get()
                .uri(uri -> withApiKey(uri.path("/institutions")
                        .queryParam("filter", "openalex_id:" + String.join("|", ids))
                        .queryParam("select", "id,display_name,type,country_code,geo")
                        .queryParam("per_page", MAX_IDS_PER_REQUEST))
                        .build())
                .retrieve()
                .body(InstitutionsResponse.class);
        if (page == null || page.results() == null) {
            throw new RestClientException("OpenAlex returned no institutions");
        }
        return page.results();
    }

    private static Optional<GeoPoint> toPoint(Institution institution, Map<String, Long> worksByInstitution,
                                                        boolean educationOnly) {
        Matcher id = INSTITUTION_URL.matcher(institution.id() == null ? "" : institution.id());
        if (!id.matches() || !worksByInstitution.containsKey(id.group(1))) {
            return Optional.empty();
        }
        if (educationOnly && !"education".equals(institution.type())) {
            return Optional.empty();
        }
        Geo geo = institution.geo();
        if (geo == null || geo.latitude() == null || geo.longitude() == null
                || !ThirdPartyData.isValidCoordinate(geo.latitude(), geo.longitude())) {
            return Optional.empty();
        }
        return Optional.of(new GeoPoint(
                id.group(1),
                ThirdPartyData.cleanText(institution.displayName()),
                ThirdPartyData.cleanText(institution.countryCode()),
                ThirdPartyData.round4(geo.latitude()),
                ThirdPartyData.round4(geo.longitude()),
                worksByInstitution.get(id.group(1))));
    }

    private UriBuilder withApiKey(UriBuilder uri) {
        return apiKey.isEmpty() ? uri : uri.queryParam("api_key", apiKey);
    }

    record GroupResponse(@JsonProperty("group_by") List<Group> groups) {
    }

    record Group(String key, long count) {
    }

    record InstitutionsResponse(List<Institution> results) {
    }

    record Institution(
            String id,
            @JsonProperty("display_name") String displayName,
            String type,
            @JsonProperty("country_code") String countryCode,
            Geo geo) {
    }

    // Double y no double: OpenAlex devuelve null para instituciones sin ubicación.
    record Geo(Double latitude, Double longitude) {
    }
}
