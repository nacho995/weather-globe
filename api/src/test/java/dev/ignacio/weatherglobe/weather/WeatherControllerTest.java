package dev.ignacio.weatherglobe.weather;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

// Levanta solo la capa web (controlador, validación, filtros, JSON) con el servicio simulado.
// Es el test que habría detectado las anotaciones que faltaban: aquí sin @RestController no hay 200.
@WebMvcTest(WeatherController.class)
class WeatherControllerTest {

    private static final String URL = "/api/weather/current";
    private static final CurrentWeather MADRID =
            new CurrentWeather(40.4, -3.7, 18.0, 50, 10.0, 180, 0, true, "2026-10-25T12:00");

    @Autowired
    MockMvc mvc;

    @MockitoBean
    WeatherService weatherService;

    @Test
    void returnsCurrentWeatherAsJson() throws Exception {
        when(weatherService.current(40.42, -3.70)).thenReturn(MADRID);

        mvc.perform(get(URL).param("lat", "40.42").param("lon", "-3.70"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lat").value(40.4))
                .andExpect(jsonPath("$.temperatureC").value(18.0))
                .andExpect(jsonPath("$.isDay").value(true));
    }

    @Test
    void rejectsLatitudeOutOfRange() throws Exception {
        mvc.perform(get(URL).param("lat", "90.01").param("lon", "0"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsMissingParameter() throws Exception {
        mvc.perform(get(URL).param("lat", "40"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void acceptsTheExactLimits() throws Exception {
        when(weatherService.current(anyDouble(), anyDouble())).thenReturn(MADRID);

        mvc.perform(get(URL).param("lat", "-90").param("lon", "180"))
                .andExpect(status().isOk());
    }

    @Test
    void providerFailureIs502WithoutLeakingDetails() throws Exception {
        when(weatherService.current(anyDouble(), anyDouble()))
                .thenThrow(new ResourceAccessException("I/O error on GET http://internal-host:8443/secret"));

        mvc.perform(get(URL).param("lat", "40").param("lon", "0"))
                .andExpect(status().isBadGateway())
                .andExpect(content().string(not(containsString("internal-host"))));
    }

    @Test
    void providerQuotaIs503() throws Exception {
        when(weatherService.current(anyDouble(), anyDouble()))
                .thenThrow(HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests",
                        HttpHeaders.EMPTY, new byte[0], StandardCharsets.UTF_8));

        mvc.perform(get(URL).param("lat", "40").param("lon", "0"))
                .andExpect(status().isServiceUnavailable());
    }
}
