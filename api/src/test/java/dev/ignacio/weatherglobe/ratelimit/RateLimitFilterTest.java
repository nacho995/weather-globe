package dev.ignacio.weatherglobe.ratelimit;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import dev.ignacio.weatherglobe.weather.WeatherController;
import dev.ignacio.weatherglobe.weather.WeatherService;

// Contexto propio con límite 2: comprueba que el filtro está de verdad registrado en Spring,
// no solo que la clase del limitador funciona aislada. Los tests comparten contexto (y por
// tanto contador), así que cada uno usa su propia IP de origen para no contaminarse.
// Acotado a WeatherController: sin esto carga todos los controladores y LayerController pide un LayerStore.
@WebMvcTest(controllers = WeatherController.class, properties = "ratelimit.requests-per-minute=2")
class RateLimitFilterTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    WeatherService weatherService;

    @Test
    void thirdRequestInTheSameMinuteGets429() throws Exception {
        String url = "/api/weather/current?lat=40.42&lon=-3.70";
        mvc.perform(get(url).with(from("192.0.2.1"))).andExpect(status().isOk());
        mvc.perform(get(url).with(from("192.0.2.1"))).andExpect(status().isOk());

        mvc.perform(get(url).with(from("192.0.2.1")))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void spoofedForwardedForDoesNotResetTheLimit() throws Exception {
        String url = "/api/weather/current?lat=40.42&lon=-3.70";
        for (int i = 0; i < 2; i++) {
            mvc.perform(get(url).with(from("192.0.2.2")).header("X-Forwarded-For", "10.0.0." + i));
        }

        mvc.perform(get(url).with(from("192.0.2.2")).header("X-Forwarded-For", "10.0.0.99"))
                .andExpect(status().isTooManyRequests());
    }

    private static RequestPostProcessor from(String ip) {
        return request -> {
            request.setRemoteAddr(ip);
            return request;
        };
    }
}
