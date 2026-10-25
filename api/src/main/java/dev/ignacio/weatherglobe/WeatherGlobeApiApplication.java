package dev.ignacio.weatherglobe;

import java.time.Clock;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
// Activa los @Scheduled: el refresco periódico de las capas de datos.
@EnableScheduling
public class WeatherGlobeApiApplication {

	public static void main(String[] args) {
		SpringApplication.run(WeatherGlobeApiApplication.class, args);
	}
	//injected en lugar de llamar Instant.now() para que los test puedan controlar el tiempo
	@Bean
	Clock clock() {
		return Clock.systemUTC();
	}
}
