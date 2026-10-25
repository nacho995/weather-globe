import type { CanvasTexture, LineSegments } from 'three';
import type { LatLon } from '../geo/coordinates';
import type { GlobeScene } from '../scene/globeScene';
import type { ScreenPoint } from '../scene/picking';
import { createCables } from './cables';
import { fetchCatalog, fetchLayer } from './client';
import { type ColumnsView, createColumns } from './columns';
import { copyFor, GROUP_ORDER, type LayerCopy } from './copy';
import { type CountryShape, findCountry, loadCountryShapes } from './countries';
import { paintCountryOverlay } from './countryOverlay';
import { RAMP_CSS_GRADIENT } from './scale';
import {
  type CountryValue,
  isCountryLayer,
  isLineLayer,
  isPointLayer,
  type LayerKind,
  type LayerSummary,
} from './types';

/** Lo que muestra una capa en el punto pulsado, listo para el HUD. */
export interface LayerHit {
  layerTitle: string;
  name: string;
  value: string;
  detail: string;
  attribution: string;
  /** Dónde poner el marcador: el elemento pulsado, no el punto exacto del clic. */
  point: LatLon;
}

export interface LayerControls {
  /** Elemento de una capa activa bajo el clic (columna o país), o null si no hay ninguno. */
  hitAt(point: LatLon, screen: ScreenPoint): LayerHit | null;
}

type View =
  | { kind: 'POINTS'; columns: ColumnsView }
  | { kind: 'LINES'; cables: LineSegments; count: number }
  | { kind: 'COUNTRIES'; texture: CanvasTexture; shapes: CountryShape[]; values: Map<string, CountryValue> };

interface LoadedLayer {
  summary: LayerSummary;
  copy: LayerCopy;
  view: View;
}

const numberFormat = new Intl.NumberFormat('es-ES');
const LEGEND_ORDER: readonly LayerKind[] = ['POINTS', 'LINES', 'COUNTRIES'];

/**
 * Panel de capas: catálogo, activación (una capa por tipo a la vez), leyenda y respuesta a
 * los clics sobre los elementos de la capa activa.
 */
export function createLayerPanel(scene: GlobeScene): LayerControls {
  const panel = requireElement('#layers-panel');
  const toggle = requireElement<HTMLButtonElement>('.layers__toggle', panel);
  const groupsRoot = requireElement('[data-field="layer-groups"]', panel);
  const legend = requireElement('[data-field="legend"]', panel);
  const errorBox = requireElement('[data-field="layers-error"]', panel);

  // Un id activo por tipo: activar otra capa de puntos apaga la anterior, pero puede convivir
  // con los cables y con una capa de países.
  const active = new Map<LayerKind, LoadedLayer>();
  // Lo último que pidió el usuario para cada tipo. Si una capa termina de cargar cuando ya se
  // ha pedido otra (o ninguna), no se muestra: misma idea que la consulta del tiempo.
  const requested = new Map<LayerKind, string | null>();
  const loaded = new Map<string, LoadedLayer>();
  const buttons = new Map<string, HTMLButtonElement>();

  // En pantallas estrechas el panel tapa el globo: arranca plegado y se pliega solo al activar
  // una capa, para que se vea el resultado.
  const narrowScreen = window.matchMedia('(max-width: 600px)');
  setExpanded(!narrowScreen.matches);
  toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') !== 'true'));

  fetchCatalog()
    .then(renderCatalog)
    .catch(() => showError('Las capas de datos no están disponibles ahora mismo.'));

  function setExpanded(expanded: boolean) {
    toggle.setAttribute('aria-expanded', String(expanded));
    panel.classList.toggle('layers--collapsed', !expanded);
  }

  function renderCatalog(catalog: LayerSummary[]) {
    groupsRoot.replaceChildren();
    const groups = new Map<string, LayerSummary[]>();
    for (const summary of catalog) {
      const group = copyFor(summary.id, summary.title, summary.metric).group;
      groups.set(group, [...(groups.get(group) ?? []), summary]);
    }
    const order = [...GROUP_ORDER, ...[...groups.keys()].filter((g) => !(GROUP_ORDER as readonly string[]).includes(g))];
    for (const group of order) {
      const entries = groups.get(group);
      if (!entries) continue;
      const section = document.createElement('section');
      const heading = document.createElement('h3');
      heading.className = 'layers__group';
      heading.textContent = group;
      const list = document.createElement('ul');
      list.className = 'layers__list';
      for (const summary of entries) {
        list.append(createOption(summary));
      }
      section.append(heading, list);
      groupsRoot.append(section);
    }
  }

  function createOption(summary: LayerSummary): HTMLLIElement {
    const copy = copyFor(summary.id, summary.title, summary.metric);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'layer-option';
    button.dataset.layer = summary.id;
    button.setAttribute('aria-pressed', 'false');
    const title = document.createElement('span');
    title.className = 'layer-option__title';
    title.textContent = copy.title;
    const count = document.createElement('span');
    count.className = 'layer-option__count';
    count.textContent = summary.loaded ? numberFormat.format(summary.items) : 'sin datos';
    button.append(title, count);
    button.disabled = !summary.loaded;
    button.addEventListener('click', () => void toggleLayer(summary, copy));
    buttons.set(summary.id, button);
    const item = document.createElement('li');
    item.append(button);
    return item;
  }

  async function toggleLayer(summary: LayerSummary, copy: LayerCopy) {
    const { kind, id } = summary;
    hideError();
    if (active.get(kind)?.summary.id === id || requested.get(kind) === id) {
      requested.set(kind, null);
      deactivate(kind);
      return;
    }
    requested.set(kind, id);
    setButtonState(id, 'loading');
    try {
      const layer = loaded.get(id) ?? (await loadLayer(summary, copy));
      loaded.set(id, layer);
      if (requested.get(kind) !== id) {
        setButtonState(id, 'off'); // mientras cargaba se pidió otra capa de este tipo, o ninguna
        return;
      }
      deactivate(kind);
      activate(layer);
    } catch {
      if (requested.get(kind) === id) {
        requested.set(kind, null);
      }
      setButtonState(id, 'off');
      showError(`No se pudo cargar «${copy.title}». Inténtalo de nuevo en un momento.`);
    }
  }

  async function loadLayer(summary: LayerSummary, copy: LayerCopy): Promise<LoadedLayer> {
    switch (summary.kind) {
      case 'POINTS': {
        const layer = await fetchLayer(summary.id, isPointLayer);
        return { summary, copy, view: { kind: 'POINTS', columns: createColumns(layer.points) } };
      }
      case 'LINES': {
        const layer = await fetchLayer(summary.id, isLineLayer);
        return { summary, copy, view: { kind: 'LINES', cables: createCables(layer.lines), count: layer.lines.length } };
      }
      case 'COUNTRIES': {
        const [layer, shapes] = await Promise.all([fetchLayer(summary.id, isCountryLayer), loadCountryShapes()]);
        const values = new Map(layer.countries.map((country) => [country.iso3, country]));
        const texture = paintCountryOverlay(shapes, layer.countries);
        return { summary, copy, view: { kind: 'COUNTRIES', texture, shapes, values } };
      }
    }
  }

  function activate(layer: LoadedLayer) {
    const { view } = layer;
    if (view.kind === 'POINTS') scene.add(view.columns.object);
    if (view.kind === 'LINES') scene.add(view.cables);
    if (view.kind === 'COUNTRIES') scene.setCountryOverlay(view.texture);
    active.set(layer.summary.kind, layer);
    setButtonState(layer.summary.id, 'on');
    renderLegend();
    if (narrowScreen.matches) {
      setExpanded(false);
    }
  }

  function deactivate(kind: LayerKind) {
    const layer = active.get(kind);
    if (!layer) return;
    const { view } = layer;
    if (view.kind === 'POINTS') scene.remove(view.columns.object);
    if (view.kind === 'LINES') scene.remove(view.cables);
    if (view.kind === 'COUNTRIES') scene.setCountryOverlay(null);
    active.delete(kind);
    setButtonState(layer.summary.id, 'off');
    renderLegend();
  }

  function setButtonState(id: string, state: 'on' | 'off' | 'loading') {
    const button = buttons.get(id);
    if (!button) return;
    button.setAttribute('aria-pressed', String(state === 'on'));
    button.classList.toggle('layer-option--loading', state === 'loading');
  }

  function renderLegend() {
    legend.replaceChildren();
    legend.hidden = active.size === 0;
    // Orden fijo por tipo: si dependiera del orden de activación, la leyenda saltaría de sitio
    // cada vez que se cambia de capa.
    const ordered = LEGEND_ORDER.map((kind) => active.get(kind)).filter((layer) => layer !== undefined);
    for (const { summary, copy, view } of ordered) {
      const block = document.createElement('div');
      block.className = 'legend-block';
      block.append(text('p', 'legend-block__title', copy.title), text('p', 'legend-block__description', copy.description));
      if (view.kind === 'POINTS') {
        const { min, max } = view.columns.range;
        block.append(scaleBar(numberFormat.format(min), numberFormat.format(max), 'Altura en escala logarítmica'));
      } else if (view.kind === 'COUNTRIES') {
        const years = [...view.values.values()].map((country) => country.year);
        const span = `${Math.min(...years)}–${Math.max(...years)}`;
        block.append(scaleBar('Menos', 'Más', `Color por percentil · datos de ${span}`));
      } else {
        block.append(text('p', 'legend-block__description', `${numberFormat.format(view.count)} cables`));
      }
      block.append(text('p', 'legend-block__source', `Fuente: ${summary.attribution}`));
      if (copy.note) {
        block.append(text('p', 'legend-block__note', copy.note));
      }
      legend.append(block);
    }
  }

  function scaleBar(minLabel: string, maxLabel: string, caption: string): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'legend-scale';
    const bar = document.createElement('div');
    bar.className = 'legend-scale__bar';
    bar.style.backgroundImage = RAMP_CSS_GRADIENT;
    const labels = document.createElement('div');
    labels.className = 'legend-scale__labels';
    labels.append(text('span', '', minLabel), text('span', '', maxLabel));
    wrapper.append(bar, labels, text('p', 'legend-scale__caption', caption));
    return wrapper;
  }

  function showError(message: string) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function hideError() {
    errorBox.hidden = true;
  }

  return {
    hitAt(point, screen) {
      const points = active.get('POINTS');
      if (points?.view.kind === 'POINTS') {
        const item = points.view.columns.itemAt(screen.clientX, screen.clientY, scene.camera, scene.canvas);
        if (item) {
          return {
            layerTitle: points.copy.title,
            name: item.name,
            value: points.copy.format(item.value),
            detail: item.countryCode,
            attribution: points.summary.attribution,
            point: { lat: item.lat, lon: item.lon },
          };
        }
      }
      const countries = active.get('COUNTRIES');
      if (countries?.view.kind === 'COUNTRIES') {
        const shape = findCountry(countries.view.shapes, point.lon, point.lat);
        if (shape) {
          const value = countries.view.values.get(shape.iso3);
          return {
            layerTitle: countries.copy.title,
            name: value?.name ?? shape.name,
            value: value ? countries.copy.format(value.value) : 'Sin datos',
            detail: value ? `Dato de ${value.year}` : 'El World Bank no publica este indicador para este país',
            attribution: countries.summary.attribution,
            point,
          };
        }
      }
      return null;
    },
  };
}

function text(tag: 'p' | 'span', className: string, content: string): HTMLElement {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = content;
  return element;
}

function requireElement<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Layer panel element not found: ${selector}`);
  }
  return element;
}
