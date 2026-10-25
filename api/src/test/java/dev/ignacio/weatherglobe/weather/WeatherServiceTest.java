package dev.ignacio.weatherglobe.weather;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.springframework.web.client.ResourceAccessException;

class WeatherServiceTest {

    private static final Instant T0 = Instant.parse("2026-10-25T12:00:00Z");
    private static final CurrentWeather MADRID =
            new CurrentWeather(40.4, -3.7, 18.0, 50, 10.0, 180, 0, true, "2026-10-25T12:00");

    private final OpenMeteoClient client = mock(OpenMeteoClient.class);
    private final Clock clock = mock(Clock.class);
    private final AtomicReference<Instant> now = new AtomicReference<>(T0);

    WeatherServiceTest() {
        when(clock.instant()).thenAnswer(inv -> now.get());
    }

    private WeatherService serviceWithCapacity(int maxEntries) {
        return new WeatherService(client, clock, maxEntries);
    }

    @Test
    void secondCallWithinTtlIsServedFromCache() {
        var service = serviceWithCapacity(100);
        when(client.fetchCurrent(any())).thenReturn(MADRID);

        service.current(40.42, -3.70);
        now.set(T0.plusSeconds(60));
        CurrentWeather second = service.current(40.42, -3.70);

        assertSame(MADRID, second);
        verify(client, times(1)).fetchCurrent(any());
    }

    @Test
    void expiredEntryIsFetchedAgain() {
        var service = serviceWithCapacity(100);
        when(client.fetchCurrent(any())).thenReturn(MADRID);

        service.current(40.42, -3.70);
        now.set(T0.plus(WeatherService.TTL));
        service.current(40.42, -3.70);

        verify(client, times(2)).fetchCurrent(any());
    }

    @Test
    void concurrentMissesOnTheSameCellTriggerOneFetch() throws Exception {
        var service = serviceWithCapacity(100);
        int threads = 20;
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch arrived = new CountDownLatch(threads);
        when(client.fetchCurrent(any())).thenAnswer(inv -> {
            release.await();
            return MADRID;
        });

        ExecutorService pool = Executors.newFixedThreadPool(threads);
        List<Future<CurrentWeather>> results = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            results.add(pool.submit(() -> {
                arrived.countDown();
                return service.current(40.42, -3.70);
            }));
        }
        // La petición a Open-Meteo sigue bloqueada mientras los 20 hilos llegan a la caché.
        // Si alguno llegara tarde vería ya la entrada completada: el test no puede ser falso positivo.
        arrived.await(5, TimeUnit.SECONDS);
        Thread.sleep(100);
        release.countDown();

        for (Future<CurrentWeather> result : results) {
            assertSame(MADRID, result.get(5, TimeUnit.SECONDS));
        }
        pool.shutdown();
        verify(client, times(1)).fetchCurrent(any());
    }

    @Test
    void failuresAreNotCached() {
        var service = serviceWithCapacity(100);
        when(client.fetchCurrent(any()))
                .thenThrow(new ResourceAccessException("timeout"))
                .thenReturn(MADRID);

        // Llega la excepción original, no un CompletionException: el controlador depende de ello.
        assertThrows(ResourceAccessException.class, () -> service.current(40.42, -3.70));
        assertSame(MADRID, service.current(40.42, -3.70));
    }

    @Test
    void leastRecentlyUsedCellIsEvictedWhenFull() {
        var service = serviceWithCapacity(2);
        when(client.fetchCurrent(any())).thenReturn(MADRID);
        GeoCell a = GeoCell.of(10, 10);
        GeoCell b = GeoCell.of(20, 20);

        service.current(10, 10);   // A
        service.current(20, 20);   // B
        service.current(10, 10);   // A otra vez: ahora B es la menos usada
        service.current(30, 30);   // C no cabe: sale B
        service.current(10, 10);   // A sigue en caché
        service.current(20, 20);   // B hay que pedirla otra vez

        verify(client, times(1)).fetchCurrent(a);
        verify(client, times(2)).fetchCurrent(b);
    }
}
