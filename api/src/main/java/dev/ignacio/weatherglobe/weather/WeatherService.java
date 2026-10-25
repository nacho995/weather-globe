package dev.ignacio.weatherglobe.weather;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

// SIRVE EL tiempo actual, cacheando one entrada por celda de grid
//TTL es 15 mins porque OpenMeteo refresca cada 900 segs
@Service
public class WeatherService {
    static final Duration TTL = Duration.ofMinutes(15);

    private final OpenMeteoClient client;
    private final Clock clock;
    private final Map<GeoCell, CachedWeather> cache;

    public WeatherService(OpenMeteoClient client, Clock clock,
                          @Value("${weather.cache.max-entries}") int maxEntries) {
        this.client = client;
        this.clock = clock;
        // LRU: con accessOrder=true cada get() mueve la entrada al final de la lista,
        // así que la primera es siempre la menos usada. removeEldestEntry la expulsa
        // en cuanto pasamos de maxEntries. Tamaño acotado, coste O(1).
        this.cache = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<GeoCell, CachedWeather> eldest) {
                return size() > maxEntries;
            }
        };
    }

    public CurrentWeather current(double lat, double lon) {
        GeoCell cell = GeoCell.of(lat, lon);
        CachedWeather entry;
        boolean mustFetch = false;

        // LinkedHashMap no es thread-safe y, en modo accessOrder, hasta get() reordena
        // la lista, así que todo acceso pasa por este candado. Solo protege operaciones
        // del mapa (microsegundos): la llamada HTTP se hace fuera.
        synchronized (cache) {
            Instant now = clock.instant();
            entry = cache.get(cell);
            if (entry == null || !entry.isFreshAt(now)) {
                entry = new CachedWeather(new CompletableFuture<>(), now);
                cache.put(cell, entry);
                mustFetch = true;
            }
        }

        // Solo el hilo que creó la entrada llama a Open-Meteo. Las peticiones simultáneas
        // a la misma celda esperan el mismo future en vez de lanzar la suya (anti-stampede).
        if (mustFetch) {
            fetchInto(cell, entry);
        }
        return await(entry.weather());
    }

    private void fetchInto(GeoCell cell, CachedWeather entry) {
        try {
            entry.weather().complete(client.fetchCurrent(cell));
        } catch (RuntimeException | Error e) {
            // Los fallos no se cachean: se quita la entrada para que la siguiente petición
            // reintente. remove(clave, valor) solo borra si nadie la ha sustituido ya.
            synchronized (cache) {
                cache.remove(cell, entry);
            }
            // Error incluido: si el future no se completara, los hilos que esperan
            // se quedarían bloqueados para siempre.
            entry.weather().completeExceptionally(e);
        }
    }

    private static CurrentWeather await(CompletableFuture<CurrentWeather> future) {
        try {
            return future.join();
        } catch (CompletionException e) {
            // join() envuelve la excepción; se relanza la original para que los
            // @ExceptionHandler del controlador la sigan reconociendo.
            if (e.getCause() instanceof RuntimeException cause) {
                throw cause;
            }
            throw e;
        }
    }

    private record CachedWeather(CompletableFuture<CurrentWeather> weather, Instant fetchedAt) {
        boolean isFreshAt(Instant now) {
            return now.isBefore(fetchedAt.plus(TTL));
        }
    }
}
