package dev.ignacio.weatherglobe.common;

import java.net.http.HttpClient;
import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Construye los RestClient de todos los proveedores externos con la misma política de timeouts.
 */
public final class HttpClients {

    private HttpClients() {
    }

    /**
     * Cliente HTTP del JDK y no SimpleClientHttpRequestFactory: en aquel el read timeout vale
     * por cada lectura, y un servidor que envía un byte cada 4 s nunca lo dispara (probado: más
     * de 25 s colgado). Aquí el read timeout cubre la respuesta entera.
     *
     * @param userAgent cabecera User-Agent, o null para la de por defecto. Wikidata exige una descriptiva.
     */
    public static RestClient.Builder restClient(String baseUrl, Duration connectTimeout, Duration readTimeout,
                                                String userAgent) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(connectTimeout)
                .build();
        var requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(readTimeout);

        RestClient.Builder builder = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory);
        if (userAgent != null) {
            builder.defaultHeader(HttpHeaders.USER_AGENT, userAgent);
        }
        return builder;
    }
}
