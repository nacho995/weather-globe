package dev.ignacio.weatherglobe.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.Test;

class FixedWindowRateLimiterTest {

    private final AtomicLong nowMillis = new AtomicLong(0);
    private final Clock clock = mock(Clock.class);

    FixedWindowRateLimiterTest() {
        when(clock.millis()).thenAnswer(inv -> nowMillis.get());
    }

    @Test
    void rejectsRequestsOverTheLimit() {
        var limiter = new FixedWindowRateLimiter(2, Duration.ofMinutes(1), clock);

        assertTrue(limiter.tryAcquire("1.1.1.1"));
        assertTrue(limiter.tryAcquire("1.1.1.1"));
        assertFalse(limiter.tryAcquire("1.1.1.1"));
    }

    @Test
    void eachClientHasItsOwnCounter() {
        var limiter = new FixedWindowRateLimiter(1, Duration.ofMinutes(1), clock);

        assertTrue(limiter.tryAcquire("1.1.1.1"));
        assertTrue(limiter.tryAcquire("2.2.2.2"));
    }

    @Test
    void newWindowResetsTheCounter() {
        var limiter = new FixedWindowRateLimiter(1, Duration.ofMinutes(1), clock);
        limiter.tryAcquire("1.1.1.1");

        nowMillis.set(Duration.ofMinutes(1).toMillis());

        assertTrue(limiter.tryAcquire("1.1.1.1"));
    }

    @Test
    void retryAfterCountsDownToTheNextWindow() {
        var limiter = new FixedWindowRateLimiter(1, Duration.ofMinutes(1), clock);

        nowMillis.set(45_500);

        assertEquals(15, limiter.secondsUntilReset());
    }
}
