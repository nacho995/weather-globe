package dev.ignacio.weatherglobe.weather;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;

@RestController
@RequestMapping("/api/weather")
public class WeatherController {
    private static final Logger log = LoggerFactory.getLogger(WeatherController.class);

    private final WeatherService weatherService;

    public WeatherController(WeatherService weatherService) {
        this.weatherService = weatherService;
    }

    @GetMapping("/current")
    public CurrentWeather current(
            @RequestParam @DecimalMin("-90.0") @DecimalMax("90.0") double lat,
            @RequestParam @DecimalMin("-180.0") @DecimalMax("180.0") double lon) {
        return weatherService.current(lat, lon);
    }

    // Open-Meteo nos ha cortado por cuota. No es un fallo puntual: 503 para que el cliente espere.
    // Spring elige el handler más específico, así que este gana al de RestClientException.
    @ExceptionHandler(HttpClientErrorException.TooManyRequests.class)
    ProblemDetail providerQuotaExhausted(HttpClientErrorException.TooManyRequests e) {
        log.warn("Open-Meteo quota exhausted: {}", e.getStatusCode());
        return ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE,
                "Weather provider quota exhausted, try again later");
    }

    //si el proveedor failed, y no el cliente: 502 sin leakear el mensaje de excepcion interno
    // El detalle sí va al log: sin él, un 502 en producción es imposible de diagnosticar.
    @ExceptionHandler(RestClientException.class)
    ProblemDetail providerUnavailable(RestClientException e) {
        log.warn("Open-Meteo call failed: {}", e.toString());
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_GATEWAY, "Weather provider unavailable");
    }
}
