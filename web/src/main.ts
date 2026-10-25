import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import './hud/hud.css';
import type { LatLon } from './geo/coordinates';
import { createHud } from './hud/hud';
import { createGlobeScene, type GlobeScene } from './scene/globeScene';
import { fetchCurrentWeather, WeatherRequestError } from './weather/api';

const container = document.querySelector<HTMLElement>('#app');
if (!container) {
  throw new Error('Missing #app element');
}

const hud = createHud();
let scene: GlobeScene | null = null;
let currentRequest: AbortController | null = null;

async function showWeatherAt(point: LatLon): Promise<void> {
  // Un clic nuevo cancela la consulta anterior. Sin esto, si la primera respuesta llega tarde,
  // pintaría en el panel el tiempo de un sitio que ya no es el marcado.
  currentRequest?.abort();
  const request = new AbortController();
  currentRequest = request;

  scene?.setMarker(point);
  hud.showLoading(point);
  try {
    hud.showWeather(point, await fetchCurrentWeather(point, request.signal));
  } catch (error) {
    if (request.signal.aborted) {
      return; // la sustituyó un clic posterior o se cerró el panel: no hay nada que enseñar
    }
    hud.showError(point, error instanceof WeatherRequestError ? error.message : 'Error inesperado.');
  }
}

hud.onClose(() => {
  currentRequest?.abort();
  scene?.setMarker(null);
});

createGlobeScene(container, {
  onPick: (point) => void showWeatherAt(point),
  onHover: (point) => hud.setCursor(point),
})
  .then((globe) => {
    scene = globe;
    container.classList.add('ready');
  })
  .catch((error: unknown) => {
    console.error(error);
    const message = document.createElement('div');
    message.className = 'fatal-error';
    // textContent y no innerHTML: el texto de un error nunca debe interpretarse como HTML.
    message.textContent = 'No se pudo iniciar el globo 3D. ¿Tu navegador tiene WebGL activado?';
    container.appendChild(message);
  });
