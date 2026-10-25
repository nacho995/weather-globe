package dev.ignacio.weatherglobe.ratelimit;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Aplica el límite por IP a TODAS las rutas. Filtrar solo por prefijo ("/api/") es un bypass
 * clásico: variantes como "//api/..." pueden no empezar por el prefijo y seguir llegando
 * al controlador.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private final FixedWindowRateLimiter limiter;

    public RateLimitFilter(@Value("${ratelimit.requests-per-minute}") int requestsPerMinute, Clock clock) {
        this.limiter = new FixedWindowRateLimiter(requestsPerMinute, Duration.ofMinutes(1), clock);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        // getRemoteAddr() es la IP real de la conexión TCP. X-Forwarded-For lo escribe el
        // cliente: si lo usáramos, cada petición podría inventarse una IP y saltarse el límite.
        if (limiter.tryAcquire(request.getRemoteAddr())) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(429);
        response.setHeader("Retry-After", String.valueOf(limiter.secondsUntilReset()));
        response.setContentType("application/problem+json");
        // Sin esto Tomcat declara ISO-8859-1, y JSON es UTF-8 por definición.
        response.setCharacterEncoding(StandardCharsets.UTF_8);
        response.getWriter().write("{\"title\":\"Too Many Requests\",\"status\":429,\"detail\":\"Rate limit exceeded\"}");
    }
}
