package dev.ignacio.weatherglobe;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

// Retrasa el primer refresco de capas para que arrancar el contexto no llame a APIs reales.
@SpringBootTest(properties = "layers.initial-delay=PT1000H")
class WeatherGlobeApiApplicationTests {

	@Test
	void contextLoads() {
	}

}
