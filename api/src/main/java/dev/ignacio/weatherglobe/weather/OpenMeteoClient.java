package dev.ignacio.weatherglobe.weather;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.fasterxml.jackson.annotation.JsonProperty;

import dev.ignacio.weatherglobe.common.HttpClients;

@Component
public class OpenMeteoClient {
    private static final String CURRENT_FIELDS =
            "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,is_day";

    private final RestClient http;

    public OpenMeteoClient(@Value("${openmeteo.base-url}") String baseUrl)  {
        //sin timeouts un proveedor lento estaria esperando request threads para siempre
        // Timeouts cortos: esta llamada está en el camino de una petición del usuario.
        this.http = HttpClients.restClient(baseUrl, Duration.ofSeconds(3), Duration.ofSeconds(5), null).build();
    }

    // fetch de las condiciones actuales en el centro de la celda dada
    public CurrentWeather fetchCurrent(GeoCell cell) {
        OpenMeteoResponse response = http.get()
                .uri(uri -> uri.path("/v1/forecast")
                        .queryParam("latitude", cell.centerLat())
                        .queryParam("longitude", cell.centerLon())
                        .queryParam("current", CURRENT_FIELDS)
                        .build())
                .retrieve()
                .body(OpenMeteoResponse.class);
        if (response == null || response.current() == null) {
            // RestClientException y no IllegalStateException: es un fallo del proveedor
            // y debe acabar en el mismo 502 que el resto de fallos de Open-Meteo.
            throw new RestClientException("OpenMeteo returned an empty body");
        }
        OpenMeteoResponse.Current c = response.current();
        return new CurrentWeather(
                cell.centerLat(),
                cell.centerLon(),
                c.temperature(),
                c.humidity(),
                c.windSpeed(),
                c.windDirection(),
                c.weatherCode(),
                c.isDay() == 1,
                c.time());
    }

    // Mirrors only the part of Open-Meteo's JSON we read; unknown fields are ignored.
    record OpenMeteoResponse(Current current) {

        record Current(
                String time,
                @JsonProperty("temperature_2m") double temperature,
                @JsonProperty("relative_humidity_2m") int humidity,
                @JsonProperty("wind_speed_10m") double windSpeed,
                @JsonProperty("wind_direction_10m") int windDirection,
                @JsonProperty("weather_code") int weatherCode,
                @JsonProperty("is_day") int isDay) {

        }
    }
}
