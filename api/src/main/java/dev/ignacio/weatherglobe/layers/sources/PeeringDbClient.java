package dev.ignacio.weatherglobe.layers.sources;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.fasterxml.jackson.annotation.JsonProperty;

import dev.ignacio.weatherglobe.common.HttpClients;
import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;
import dev.ignacio.weatherglobe.layers.ThirdPartyData;

/** Centros de datos ("facilities") registrados en PeeringDB. Lectura anónima, sin clave. */
@Component
public class PeeringDbClient {

    private final RestClient http;

    @Autowired
    public PeeringDbClient(@Value("${peeringdb.base-url}") String baseUrl,
                           @Value("${layers.user-agent}") String userAgent) {
        this(HttpClients.restClient(baseUrl, Duration.ofSeconds(5), Duration.ofSeconds(60), userAgent).build());
    }

    PeeringDbClient(RestClient http) {
        this.http = http;
    }

    /** ~5.300 centros con coordenadas; unos 600 no las tienen y se descartan. */
    public List<GeoPoint> facilities() {
        FacilityResponse response = http.get()
                .uri(uri -> uri.path("/api/fac")
                        .queryParam("fields", "id,name,country,latitude,longitude,net_count")
                        .build())
                .retrieve()
                .body(FacilityResponse.class);
        if (response == null || response.data() == null) {
            throw new RestClientException("PeeringDB returned no facilities");
        }

        List<GeoPoint> points = new ArrayList<>();
        for (Facility f : response.data()) {
            if (f.id() == null || f.latitude() == null || f.longitude() == null
                    || !ThirdPartyData.isValidCoordinate(f.latitude(), f.longitude())) {
                continue;
            }
            points.add(new GeoPoint("fac-" + f.id(), ThirdPartyData.cleanText(f.name()), ThirdPartyData.cleanText(f.country()),
                    ThirdPartyData.round4(f.latitude()), ThirdPartyData.round4(f.longitude()),
                    f.networkCount() == null ? 0 : f.networkCount()));
        }
        return points;
    }

    record FacilityResponse(List<Facility> data) {
    }

    // Wrappers (Long, Double, Integer) porque PeeringDB devuelve null en los campos que faltan.
    record Facility(Long id, String name, String country, Double latitude, Double longitude,
                    @JsonProperty("net_count") Integer networkCount) {
    }
}
