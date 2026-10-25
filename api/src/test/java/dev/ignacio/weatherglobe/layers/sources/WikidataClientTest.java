package dev.ignacio.weatherglobe.layers.sources;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import dev.ignacio.weatherglobe.layers.PointLayer.GeoPoint;

class WikidataClientTest {

    private static final String RESPONSE = """
            {"results": {"bindings": [
              {"co": {"value": "http://www.wikidata.org/entity/Q2283"}, "coLabel": {"value": "Microsoft"},
               "employees": {"value": "228000"}, "hqCoord": {"value": "Point(-122.1238 47.6694)"}, "countryCode": {"value": "US"}},
              {"co": {"value": "http://www.wikidata.org/entity/Q86603987"}, "coLabel": {"value": "Fintech Band"},
               "employees": {"value": "846554"}, "hqCoord": {"value": "Point(35.04 48.46)"}},
              {"co": {"value": "http://www.wikidata.org/entity/Q188273"}, "coLabel": {"value": "Q188273"},
               "employees": {"value": "20324"}, "hqCoord": {"value": "Point(10 10)"}},
              {"co": {"value": "http://www.wikidata.org/entity/Q1"}, "coLabel": {"value": "Moon Corp"},
               "employees": {"value": "100"}, "hqCoord": {"value": "<http://www.wikidata.org/entity/Q405> Point(10 10)"}},
              {"co": {"value": "http://www.wikidata.org/entity/Q2"}, "coLabel": {"value": "Typo Corp"},
               "employees": {"value": "90000000"}, "hqCoord": {"value": "Point(10 10)"}},
              {"co": {"value": "http://www.wikidata.org/entity/Q3"}, "coLabel": {"value": "Broken Coords"},
               "employees": {"value": "100"}, "hqCoord": {"value": "Point(500 10)"}}
            ]}}""";

    @Test
    void keepsOnlyPlausibleLabelledEarthBoundCompanies() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://query.example");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        // POST: las llaves del SPARQL en una URL GET romperían la plantilla de URI de Spring.
        server.expect(requestTo("https://query.example/sparql"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess(RESPONSE, MediaType.parseMediaType("application/sparql-results+json")));

        List<GeoPoint> companies = new WikidataClient(builder.build(), Set.of("Q86603987")).softwareCompanies();

        assertEquals(1, companies.size());
        GeoPoint microsoft = companies.get(0);
        assertEquals("Microsoft", microsoft.name());
        assertEquals(47.6694, microsoft.lat());
        assertEquals(-122.1238, microsoft.lon());
        assertEquals("US", microsoft.countryCode());
        server.verify();
    }
}
