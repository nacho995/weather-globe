package dev.ignacio.weatherglobe.layers.sources;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import dev.ignacio.weatherglobe.common.HttpClients;
import dev.ignacio.weatherglobe.layers.LineLayer.GeoLine;
import dev.ignacio.weatherglobe.layers.ThirdPartyData;

/**
 * Trazados de cables submarinos (GeoJSON de submarinecablemap.com).
 *
 * Si el formato cambia (p. ej. aparece un LineString en vez de MultiLineString), la lectura falla
 * entera y se sigue sirviendo la copia anterior: mejor eso que un mapa a medias sin aviso.
 */
@Component
public class SubmarineCableClient {

    static final String DEFAULT_COLOR = "#00ff9c";
    // El color acaba en el CSS o el material del frontend: solo se acepta un hex limpio.
    private static final Pattern HEX_COLOR = Pattern.compile("#[0-9a-fA-F]{6}");

    private final RestClient http;

    @Autowired
    public SubmarineCableClient(@Value("${cables.base-url}") String baseUrl,
                                @Value("${layers.user-agent}") String userAgent) {
        this(HttpClients.restClient(baseUrl, Duration.ofSeconds(5), Duration.ofSeconds(30), userAgent).build());
    }

    SubmarineCableClient(RestClient http) {
        this.http = http;
    }

    public List<GeoLine> cables() {
        FeatureCollection collection = http.get()
                .uri("/api/v3/cable/cable-geo.json")
                .retrieve()
                .body(FeatureCollection.class);
        if (collection == null || collection.features() == null) {
            throw new RestClientException("Cable map returned no features");
        }

        // Un mismo cable llega partido en varios features con el mismo id: se unen sus tramos.
        Map<String, GeoLine> byId = new LinkedHashMap<>();
        for (Feature feature : collection.features()) {
            if (feature.properties() == null || feature.properties().id() == null || feature.geometry() == null
                    || feature.geometry().coordinates() == null) {
                continue;
            }
            Properties props = feature.properties();
            List<double[][]> paths = cleanPaths(feature.geometry().coordinates());
            if (paths.isEmpty()) {
                continue;
            }
            byId.merge(props.id(),
                    new GeoLine(ThirdPartyData.cleanText(props.id()), ThirdPartyData.cleanText(props.name()),
                            validColor(props.color()), paths),
                    (existing, extra) -> {
                        existing.paths().addAll(extra.paths());
                        return existing;
                    });
        }
        return new ArrayList<>(byId.values());
    }

    /** Descarta puntos inválidos y tramos con menos de 2 puntos (no se pueden dibujar). */
    private static List<double[][]> cleanPaths(List<List<List<Double>>> lines) {
        List<double[][]> paths = new ArrayList<>();
        for (List<List<Double>> line : lines) {
            if (line == null) {
                continue;
            }
            List<double[]> points = new ArrayList<>();
            for (List<Double> pair : line) {
                if (pair == null || pair.size() < 2 || pair.get(0) == null || pair.get(1) == null) {
                    continue;
                }
                double lon = pair.get(0);
                double lat = pair.get(1);
                if (ThirdPartyData.isValidCoordinate(lat, lon)) {
                    points.add(new double[] {ThirdPartyData.round4(lon), ThirdPartyData.round4(lat)});
                }
            }
            if (points.size() >= 2) {
                paths.add(points.toArray(double[][]::new));
            }
        }
        return paths;
    }

    private static String validColor(String color) {
        return color != null && HEX_COLOR.matcher(color).matches() ? color : DEFAULT_COLOR;
    }

    record FeatureCollection(List<Feature> features) {
    }

    record Feature(Properties properties, Geometry geometry) {
    }

    record Properties(String id, String name, String color) {
    }

    // MultiLineString: lista de líneas, cada línea lista de pares [lon, lat].
    record Geometry(String type, List<List<List<Double>>> coordinates) {
    }
}
