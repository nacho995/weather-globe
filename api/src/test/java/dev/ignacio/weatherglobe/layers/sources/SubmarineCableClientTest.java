package dev.ignacio.weatherglobe.layers.sources;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import dev.ignacio.weatherglobe.layers.LineLayer.GeoLine;

class SubmarineCableClientTest {

    private static final String GEOJSON = """
            {"type": "FeatureCollection", "features": [
              {"properties": {"id": "marea", "name": "MAREA", "color": "#ff0000"},
               "geometry": {"type": "MultiLineString", "coordinates": [[[-2.12345678, 43.3], [-74.0, 39.9]]]}},
              {"properties": {"id": "marea", "name": "MAREA", "color": "#ff0000"},
               "geometry": {"type": "MultiLineString", "coordinates": [[[-74.0, 39.9], [-76.0, 36.8]]]}},
              {"properties": {"id": "evil", "name": "Evil", "color": "red;background:url(javascript:alert(1))"},
               "geometry": {"type": "MultiLineString", "coordinates": [[[0, 0], [999, 0], [1, 1]], [[5, 5]]]}}
            ]}""";

    @Test
    void mergesFeaturesOfTheSameCableAndCleansData() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://cables.example");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://cables.example/api/v3/cable/cable-geo.json"))
                .andRespond(withSuccess(GEOJSON, MediaType.APPLICATION_JSON));

        List<GeoLine> cables = new SubmarineCableClient(builder.build()).cables();

        assertEquals(2, cables.size());
        GeoLine marea = cables.get(0);
        assertEquals(2, marea.paths().size(), "two features with the same id become one cable");
        assertArrayEquals(new double[] {-2.1235, 43.3}, marea.paths().get(0)[0]);

        GeoLine evil = cables.get(1);
        assertEquals(SubmarineCableClient.DEFAULT_COLOR, evil.color());
        assertEquals(1, evil.paths().size(), "single-point path dropped");
        assertEquals(2, evil.paths().get(0).length, "out-of-range point dropped");
    }
}
