package dev.ignacio.weatherglobe.layers;

import java.time.Clock;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Mantiene la última copia buena de cada capa.
 *
 * Las peticiones del usuario solo leen de memoria; los proveedores se consultan en segundo plano.
 * Si un proveedor cae o devuelve basura, se sigue sirviendo la copia anterior.
 */
@Component
public class LayerStore {

    private static final Logger log = LoggerFactory.getLogger(LayerStore.class);
    // La URL de OpenAlex lleva la clave como parámetro y las excepciones incluyen la URL.
    private static final Pattern API_KEY_PARAM = Pattern.compile("api_key=[^&\\s\"]+");

    private final LayerCatalog catalog;
    private final LayerSnapshotFiles files;
    private final Clock clock;
    private final Duration maxAge;
    // Escribe el hilo del scheduler y leen los hilos de las peticiones: necesita ser concurrente.
    private final ConcurrentHashMap<LayerId, Layer> snapshots = new ConcurrentHashMap<>();

    public LayerStore(LayerCatalog catalog, LayerSnapshotFiles files, Clock clock,
                      @Value("${layers.max-age}") Duration maxAge) {
        this.catalog = catalog;
        this.files = files;
        this.clock = clock;
        this.maxAge = maxAge;
        // Arrancar con lo último guardado: hay datos al instante, y en desarrollo reiniciar la app
        // no vuelve a descargar todo cada vez.
        snapshots.putAll(files.loadAll());
    }

    /**
     * Cada check-interval (1 h) refresca solo las capas caducadas (más de max-age, 24 h). Así una
     * capa que falló se reintenta en una hora, y una sana no se pide más de una vez al día.
     */
    @Scheduled(initialDelayString = "${layers.initial-delay}", fixedDelayString = "${layers.check-interval}")
    public void refreshStale() {
        for (LayerId id : LayerId.values()) {
            if (!isFresh(id)) {
                refresh(id);
            }
        }
    }

    void refresh(LayerId id) {
        Layer layer;
        try {
            layer = catalog.fetch(id);
        } catch (RuntimeException e) {
            log.warn("Layer {} refresh failed, keeping previous snapshot: {}", id.slug(), redact(e.toString()));
            return;
        }
        if (layer.size() < id.minItems()) {
            log.warn("Layer {} rejected: {} items, expected at least {}", id.slug(), layer.size(), id.minItems());
            return;
        }
        snapshots.put(id, layer);
        log.info("Layer {} refreshed: {} items", id.slug(), layer.size());
        try {
            files.save(id, layer);
        } catch (RuntimeException e) {
            // La capa ya se sirve desde memoria; solo se pierde poder arrancar con ella sin red.
            log.warn("Layer {} could not be saved to disk: {}", id.slug(), e.toString());
        }
    }

    public Optional<Layer> get(LayerId id) {
        return Optional.ofNullable(snapshots.get(id));
    }

    private boolean isFresh(LayerId id) {
        Layer layer = snapshots.get(id);
        return layer != null && layer.info().fetchedAt().plus(maxAge).isAfter(clock.instant());
    }

    static String redact(String text) {
        return API_KEY_PARAM.matcher(text).replaceAll("api_key=***");
    }
}
