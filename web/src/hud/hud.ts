import type { LatLon } from '../geo/coordinates';
import { compassPoint, formatLatLon } from '../geo/format';
import type { CurrentWeather } from '../weather/api';
import { describeWeatherCode } from '../weather/wmo';

/** Un elemento de una capa de datos (empresa, centro de datos, país...), ya formateado. */
export interface HudItem {
  layerTitle: string;
  name: string;
  value: string;
  detail: string;
  attribution: string;
  point: LatLon;
  /** Enlace externo opcional ("Ver ofertas"). */
  link?: { href: string; label: string };
}

export interface Hud {
  /** Abre el panel en un punto mientras se espera la respuesta. */
  showLoading(point: LatLon): void;
  showWeather(point: LatLon, weather: CurrentWeather): void;
  showError(point: LatLon, message: string): void;
  /** Ficha de un elemento de capa en lugar del tiempo. */
  showItem(item: HudItem): void;
  /** Coordenadas bajo el cursor en la barra superior; null cuando el cursor sale del globo. */
  setCursor(point: LatLon | null): void;
  /** Se llama al cerrar el panel (botón o tecla Escape). */
  onClose(callback: () => void): void;
}

/**
 * Rellena el HUD declarado en index.html. Todo el texto entra con textContent: aunque un dato
 * viniera manipulado, nunca se interpretaría como HTML.
 */
export function createHud(): Hud {
  const panel = requireElement<HTMLElement>('#weather-panel');
  const field = <T extends Element = HTMLElement>(name: string) => requireElement<T>(`[data-field="${name}"]`, panel);
  const title = requireElement<HTMLElement>('#weather-panel-title', panel);
  const coords = field('coords');
  const status = field('status');
  const readings = field('readings');
  const item = field('item');
  const weatherSource = field('weather-source');
  const itemSource = field('item-source');
  const cursorReadout = requireElement<HTMLElement>('#cursor-readout');
  const closeListeners: Array<() => void> = [];

  /** Abre el panel en modo tiempo o en modo ficha de capa; cada modo tiene su título y su fuente. */
  const open = (point: LatLon, mode: 'weather' | 'item', heading = 'Observación') => {
    title.textContent = heading;
    coords.textContent = formatLatLon(point);
    weatherSource.hidden = mode !== 'weather';
    itemSource.hidden = mode !== 'item';
    item.hidden = mode !== 'item';
    if (mode === 'item') {
      readings.hidden = true;
      status.hidden = true;
    }
    panel.hidden = false;
  };
  const close = () => {
    panel.hidden = true;
    closeListeners.forEach((listener) => listener());
  };

  requireElement<HTMLButtonElement>('.hud-panel__close', panel).addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      close();
    }
  });
  startUtcClock(requireElement<HTMLElement>('#utc-clock'));

  return {
    showLoading(point) {
      open(point, 'weather');
      readings.hidden = true;
      status.hidden = false;
      status.className = 'hud-status hud-status--loading';
      status.textContent = 'Consultando estación…';
    },
    showWeather(point, weather) {
      open(point, 'weather');
      status.hidden = true;
      readings.hidden = false;
      // Math.round y no toFixed(0): toFixed convierte -0,3 en "-0".
      field('temperature').textContent = String(Math.round(weather.temperatureC));
      field('condition').textContent = `${describeWeatherCode(weather.weatherCode)} · ${weather.isDay ? 'de día' : 'de noche'}`;
      // La dirección meteorológica es de dónde VIENE el viento; la flecha apunta hacia dónde va.
      field<SVGElement>('wind-arrow').style.transform = `rotate(${weather.windDirectionDeg + 180}deg)`;
      field('wind').textContent = `${Math.round(weather.windSpeedKmh)} km/h del ${compassPoint(weather.windDirectionDeg)}`;
      field('humidity').textContent = `${Math.round(weather.humidityPct)} %`;
      field('observed').textContent = `${weather.observedAt.slice(11, 16)} UTC`;
    },
    showError(point, message) {
      open(point, 'weather');
      readings.hidden = true;
      status.hidden = false;
      status.className = 'hud-status hud-status--error';
      status.textContent = message;
    },
    showItem(hit) {
      open(hit.point, 'item', hit.layerTitle);
      field('item-name').textContent = hit.name;
      field('item-value').textContent = hit.value;
      field('item-detail').textContent = hit.detail;
      itemSource.textContent = `Fuente: ${hit.attribution}`;
      const link = field<HTMLAnchorElement>('item-link');
      // Segunda comprobación además de la del cliente: a un href solo llega https.
      const href = hit.link?.href.startsWith('https://') ? hit.link.href : null;
      link.hidden = href === null;
      if (href && hit.link) {
        link.href = href;
        link.textContent = `${hit.link.label} ↗`;
      }
    },
    setCursor(point) {
      cursorReadout.textContent = point ? formatLatLon(point) : 'Pasa el cursor por el globo';
    },
    onClose(callback) {
      closeListeners.push(callback);
    },
  };
}

function requireElement<T extends Element>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    // Si falta algo del HTML, mejor fallar al arrancar que tener un panel a medias.
    throw new Error(`HUD element not found: ${selector}`);
  }
  return element;
}

/** Hora UTC en la barra: la línea día/noche del globo corresponde a esta hora. */
function startUtcClock(element: HTMLElement): void {
  const tick = () => {
    element.textContent = `UTC ${new Date().toISOString().slice(11, 16)}`;
  };
  tick();
  window.setInterval(tick, 10_000);
}
