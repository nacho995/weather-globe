package dev.ignacio.weatherglobe.layers.sources;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.startsWith;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;

class OpenAlexClientTest {

    private static final String GROUPS = """
            {"group_by": [
              {"key": "https://openalex.org/I1", "key_display_name": "Uni One", "count": 50},
              {"key": "https://openalex.org/I2", "key_display_name": "Big Lab", "count": 90},
              {"key": "https://openalex.org/I3", "key_display_name": "No Geo", "count": 70},
              {"key": "unknown", "key_display_name": "Unknown", "count": 999},
              {"key": "https://openalex.org/I4&api_key=stolen", "key_display_name": "Injection", "count": 999}
            ]}""";

    private static final String INSTITUTIONS = """
            {"results": [
              {"id": "https://openalex.org/I1", "display_name": "Uni One", "type": "education", "country_code": "ES",
               "geo": {"latitude": 40.41234567, "longitude": -3.7}},
              {"id": "https://openalex.org/I2", "display_name": "Big Lab", "type": "company", "country_code": "US",
               "geo": {"latitude": 37.4, "longitude": -122.1}},
              {"id": "https://openalex.org/I3", "display_name": "No Geo", "type": "education", "country_code": "FR",
               "geo": {"latitude": null, "longitude": null}}
            ]}""";

    private final RestClient.Builder builder = RestClient.builder().baseUrl("https://api.example");
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

    @Test
    void joinsCountsWithLocationsAndSortsByCount() {
        expectGroupsThenInstitutions();

        List<GeoPoint> points = new OpenAlexClient(builder.build(), "").topInstitutions("x:1", LocalDate.of(2023, 1, 1), false);

        assertEquals(List.of("I2", "I1"), points.stream().map(GeoPoint::id).toList());
        assertEquals(90, points.get(0).value());
        assertEquals(40.4123, points.get(1).lat(), "coordinates rounded to 4 decimals");
        server.verify();
    }

    @Test
    void educationOnlyDropsCompanies() {
        expectGroupsThenInstitutions();

        List<GeoPoint> points = new OpenAlexClient(builder.build(), "").topInstitutions("x:1", LocalDate.of(2023, 1, 1), true);

        assertEquals(List.of("I1"), points.stream().map(GeoPoint::id).toList());
    }

    @Test
    void onlyWellFormedIdsReachTheSecondRequestAndApiKeyIsSent() {
        server.expect(requestTo(startsWith("https://api.example/works")))
                .andRespond(withSuccess(GROUPS, MediaType.APPLICATION_JSON));
        server.expect(request -> {
            String query = URLDecoder.decode(request.getURI().getRawQuery(), StandardCharsets.UTF_8);
            assertTrue(query.contains("filter=openalex_id:I1|I2|I3&"), query);
            assertTrue(query.contains("api_key=secret"), query);
        }).andRespond(withSuccess(INSTITUTIONS, MediaType.APPLICATION_JSON));

        new OpenAlexClient(builder.build(), "secret").topInstitutions("x:1", LocalDate.of(2023, 1, 1), false);

        server.verify();
    }

    private void expectGroupsThenInstitutions() {
        server.expect(requestTo(startsWith("https://api.example/works")))
                .andRespond(withSuccess(GROUPS, MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith("https://api.example/institutions")))
                .andRespond(withSuccess(INSTITUTIONS, MediaType.APPLICATION_JSON));
    }
}
