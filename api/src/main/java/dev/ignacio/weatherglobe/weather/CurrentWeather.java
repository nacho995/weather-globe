package dev.ignacio.weatherglobe.weather;

public record CurrentWeather(
        double lat,
        double lon,
        double temperatureC,
        int humidityPct,
        double windSpeedKmh,
        int windDirectionDeg,
        int weatherCode,
        boolean isDay,
        String observedAt) {
}
