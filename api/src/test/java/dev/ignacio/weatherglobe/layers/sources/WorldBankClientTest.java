package dev.ignacio.weatherglobe.layers.sources;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.startsWith;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import dev.ignacio.weatherglobe.layers.CountryLayer.CountryValue;

class WorldBankClientTest {

    // Como el real: "id" del listado es ISO3; en las filas del indicador, country.id es ISO2.
    private static final String COUNTRIES = """
            [{"page":1,"pages":1},[
              {"id":"ESP","region":{"value":"Europe & Central Asia"}},
              {"id":"ISR","region":{"value":"Middle East, North Africa, Afghanistan & Pakistan"}},
              {"id":"EUU","region":{"value":"Aggregates"}},
              {"id":"WLD","region":{"value":"Aggregates "}}
            ]]""";

    private static final String INDICATOR = """
            [{"page":1,"pages":1},[
              {"country":{"id":"ES","value":"Spain"},"countryiso3code":"ESP","date":"2023","value":1.49},
              {"country":{"id":"IL","value":"Israel"},"countryiso3code":"ISR","date":"2023","value":6.35},
              {"country":{"id":"EU","value":"European Union"},"countryiso3code":"EUU","date":"2023","value":2.2},
              {"country":{"id":"1W","value":"World"},"countryiso3code":"WLD","date":"2023","value":2.6},
              {"country":{"id":"XX","value":"Old Data"},"countryiso3code":"OLD","date":"1997","value":9.9},
              {"country":{"id":"YY","value":"No Data"},"countryiso3code":"NUL","date":"2023","value":null},
              {"country":{"id":"ZZ","value":"No Code"},"countryiso3code":"","date":"2023","value":1.0}
            ]]""";

    private final RestClient.Builder builder = RestClient.builder().baseUrl("https://wb.example");
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

    @Test
    void keepsRealCountriesWithRecentValuesOnly() {
        server.expect(requestTo(startsWith("https://wb.example/v2/country?")))
                .andRespond(withSuccess(COUNTRIES, MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith("https://wb.example/v2/country/all/indicator/GB.XPD.RSDV.GD.ZS")))
                .andRespond(withSuccess(INDICATOR, MediaType.APPLICATION_JSON));

        List<CountryValue> values = new WorldBankClient(builder.build()).latestValues("GB.XPD.RSDV.GD.ZS", 2016);

        assertEquals(List.of("ESP", "ISR"), values.stream().map(CountryValue::iso3).toList());
        assertEquals(new CountryValue("ISR", "Israel", 6.35, 2023), values.get(1));
    }

    @Test
    void failsInsteadOfSilentlyTruncatingPaginatedData() {
        server.expect(requestTo(startsWith("https://wb.example/v2/country?")))
                .andRespond(withSuccess(COUNTRIES.replace("\"pages\":1", "\"pages\":2"), MediaType.APPLICATION_JSON));

        assertThrows(RestClientException.class,
                () -> new WorldBankClient(builder.build()).latestValues("GB.XPD.RSDV.GD.ZS", 2016));
    }

    @Test
    void failsOnErrorShapedResponse() {
        server.expect(requestTo(startsWith("https://wb.example/v2/country?")))
                .andRespond(withSuccess("[{\"message\":[{\"id\":\"120\",\"value\":\"Invalid value\"}]}]",
                        MediaType.APPLICATION_JSON));

        assertThrows(RestClientException.class,
                () -> new WorldBankClient(builder.build()).latestValues("NOPE", 2016));
    }
}
