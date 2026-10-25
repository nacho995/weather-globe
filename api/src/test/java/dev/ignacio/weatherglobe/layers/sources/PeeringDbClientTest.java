package dev.ignacio.weatherglobe.layers.sources;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.startsWith;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;

class PeeringDbClientTest {

    @Test
    void dropsFacilitiesWithoutCoordinates() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://pdb.example");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(startsWith("https://pdb.example/api/fac")))
                .andRespond(withSuccess("""
                        {"data": [
                          {"id": 1, "name": "Equinix DC1", "country": "US", "latitude": 39.0163, "longitude": -77.459, "net_count": 523},
                          {"id": 2, "name": "No Coords", "country": "ES", "latitude": null, "longitude": null, "net_count": 3},
                          {"id": 3, "name": "No Count", "country": "DE", "latitude": 50.1, "longitude": 8.6, "net_count": null}
                        ]}""", MediaType.APPLICATION_JSON));

        List<GeoPoint> facilities = new PeeringDbClient(builder.build()).facilities();

        assertEquals(List.of("fac-1", "fac-3"), facilities.stream().map(GeoPoint::id).toList());
        assertEquals(523, facilities.get(0).value());
        assertEquals(0, facilities.get(1).value());
    }
}
