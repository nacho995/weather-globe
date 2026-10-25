package dev.ignacio.weatherglobe.ratelimit;

import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Limita cada cliente a {@code limit} peticiones por ventana fija (p. ej. 60 por minuto).
 *
 * Ventana fija y no token bucket: es más simple y aquí basta. El coste conocido es que
 * en el cambio de ventana un cliente puede colar hasta 2 x limit en pocos segundos.
 *
 * El mapa se vacía en cada ventana, así que solo guarda los clientes del último minuto.
 * No resiste a un atacante con miles de IPs distintas por minuto: eso se para delante
 * (proxy inverso o CDN), no dentro de la aplicación.
 */
public class FixedWindowRateLimiter {

    private final int limit;
    private final long windowMillis;
    private final Clock clock;
    private final ConcurrentHashMap<String, AtomicInteger> counts = new ConcurrentHashMap<>();
    private volatile long windowStart;

    public FixedWindowRateLimiter(int limit, Duration window, Clock clock) {
        this.limit = limit;
        this.windowMillis = window.toMillis();
        this.clock = clock;
        this.windowStart = clock.millis();
    }

    /** Cuenta una petición del cliente y dice si entra dentro del límite. */
    public boolean tryAcquire(String clientId) {
        rollWindowIfExpired();
        // AtomicInteger: dos peticiones simultáneas de la misma IP no pueden pisarse el contador.
        return counts.computeIfAbsent(clientId, id -> new AtomicInteger()).incrementAndGet() <= limit;
    }

    /** Segundos hasta la próxima ventana, para la cabecera Retry-After (mínimo 1). */
    public long secondsUntilReset() {
        long remainingMillis = windowStart + windowMillis - clock.millis();
        return Math.max(1, (remainingMillis + 999) / 1000);
    }

    private void rollWindowIfExpired() {
        long now = clock.millis();
        if (now - windowStart < windowMillis) {
            return;
        }
        // Doble comprobación: varios hilos pueden ver la ventana caducada a la vez,
        // pero solo el primero que entra la reinicia.
        synchronized (this) {
            if (now - windowStart >= windowMillis) {
                counts.clear();
                windowStart = now;
            }
        }
    }
}
