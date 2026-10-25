import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import './hud/hud.css';
import './layers/layers.css';
import './layers/ranking.css';
import type { LatLon } from './geo/coordinates';
import { createHud } from './hud/hud';
import type { LayerHit } from './layers/hits';
import { createLayerPanel, type LayerControls } from './layers/layerPanel';
import { createRankingSheet } from './layers/rankingSheet';
import { createGlobeScene, type GlobeScene } from './scene/globeScene';
import type { ScreenPoint } from './scene/picking';
import { fetchCurrentWeather, WeatherRequestError } from './weather/api';

const container = document.querySelector<HTMLElement>('#app');
if (!container) {
  throw new Error('Missing #app element');
}

const hud = createHud();
let scene: GlobeScene | null = null;
let layers: LayerControls | null = null;
let currentRequest: AbortController | null = null;

/**
 * Un clic enseña lo que haya debajo, por orden: un elemento de la capa activa (una columna, un
 * país) y, si no hay ninguno, el tiempo de ese punto.
 */
function handlePick(point: LatLon, screen: ScreenPoint): void {
  const hit = layers?.hitAt(point, screen);
  if (hit) {
    showHit(hit);
    return;
  }
  void showWeatherAt(point);
}

/** Ficha de un elemento de capa: marca su punto y la enseña en el HUD. */
function showHit(hit: LayerHit): void {
  currentRequest?.abort(); // una consulta del tiempo en vuelo no debe pisar la ficha
  scene?.setMarker(hit.point);
  hud.showItem(hit);
}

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

const narrowScreen = window.matchMedia('(max-width: 600px)');
const ranking = createRankingSheet({
  onSelect(hit) {
    // En móvil el listado tapa el globo: se cierra para ver adónde vuela la cámara.
    if (narrowScreen.matches) ranking.close();
    scene?.flyTo(hit.point);
    showHit(hit);
  },
  onTabShown: (layerId) => layers?.showLayer(layerId),
});

hud.onClose(() => {
  currentRequest?.abort();
  scene?.setMarker(null);
});

createGlobeScene(container, {
  onPick: handlePick,
  onHover: (point) => hud.setCursor(point),
})
  .then((globe) => {
    scene = globe;
    layers = createLayerPanel(globe, { onOpenRanking: (tab) => ranking.open(tab) });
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
