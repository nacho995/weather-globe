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
import { companyHit, type LayerHit, pointHit } from './hits';
import type { RankingTab } from './rankingSheet';
import { RAMP_CSS_GRADIENT } from './scale';
import {
  type CountryValue,
  type HiringCompany,
  isCompanyLayer,
  isCountryLayer,
  isLineLayer,
  isPointLayer,
  type LayerKind,
  type LayerSummary,
} from './types';

export type { LayerHit } from './hits';

export interface LayerControls {
  /** Elemento de una capa activa bajo el clic (columna o país), o null si no hay ninguno. */
  hitAt(point: LatLon, screen: ScreenPoint): LayerHit | null;
  /** Activa una capa si no lo está ya (la usa el listado al cambiar de pestaña). */
  showLayer(id: string): void;
}

export interface LayerPanelOptions {
  /** El usuario pulsa "Ver listado" en la leyenda de una capa de empresas. */
  onOpenRanking(tab: RankingTab): void;
}

/**
 * Huecos de la escena: una capa de columnas, una de líneas y una de países a la vez. Las empresas
 * que contratan también son columnas, así que comparten hueco con las demás capas de puntos.
 */
type Slot = 'POINTS' | 'LINES' | 'COUNTRIES';
const slotOf = (kind: LayerKind): Slot => (kind === 'COMPANIES' ? 'POINTS' : kind);

type View =
  | { kind: 'POINTS'; columns: ColumnsView }
  | { kind: 'COMPANIES'; columns: ColumnsView; companies: Map<string, HiringCompany> }
  | { kind: 'LINES'; cables: LineSegments; count: number }
  | { kind: 'COUNTRIES'; texture: CanvasTexture; shapes: CountryShape[]; values: Map<string, CountryValue> };

interface LoadedLayer {
  summary: LayerSummary;
  copy: LayerCopy;
  view: View;
}

const numberFormat = new Intl.NumberFormat('es-ES');
const LEGEND_ORDER: readonly Slot[] = ['POINTS', 'LINES', 'COUNTRIES'];
/** Capas de empresas que tienen listado, y la pestaña que abre cada una. */
const RANKING_TABS: Readonly<Record<string, RankingTab>> = {
  'software-companies': 'relevant',
  'hiring-companies': 'accessible',
};

/**
 * Panel de capas: catálogo, activación (una capa por hueco a la vez), leyenda y respuesta a
 * los clics sobre los elementos de la capa activa.
 */
export function createLayerPanel(scene: GlobeScene, options: LayerPanelOptions): LayerControls {
  const panel = requireElement('#layers-panel');
  const toggle = requireElement<HTMLButtonElement>('.layers__toggle', panel);
  const groupsRoot = requireElement('[data-field="layer-groups"]', panel);
  const legend = requireElement('[data-field="legend"]', panel);
  const errorBox = requireElement('[data-field="layers-error"]', panel);

  const active = new Map<Slot, LoadedLayer>();
  // Lo último que pidió el usuario para cada hueco. Si una capa termina de cargar cuando ya se
  // ha pedido otra (o ninguna), no se muestra: misma idea que la consulta del tiempo.
  const requested = new Map<Slot, string | null>();
  const loaded = new Map<string, LoadedLayer>();
  const buttons = new Map<string, HTMLButtonElement>();
  const catalogEntries = new Map<string, { summary: LayerSummary; copy: LayerCopy }>();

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
    catalogEntries.set(summary.id, { summary, copy });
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
    const { id } = summary;
    const slot = slotOf(summary.kind);
    hideError();
    if (active.get(slot)?.summary.id === id || requested.get(slot) === id) {
      requested.set(slot, null);
      deactivate(slot);
      return;
    }
    requested.set(slot, id);
    setButtonState(id, 'loading');
    try {
      const layer = loaded.get(id) ?? (await loadLayer(summary, copy));
      loaded.set(id, layer);
      if (requested.get(slot) !== id) {
        setButtonState(id, 'off'); // mientras cargaba se pidió otra capa de este hueco, o ninguna
        return;
      }
      deactivate(slot);
      activate(layer);
    } catch {
      if (requested.get(slot) === id) {
        requested.set(slot, null);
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
      case 'COMPANIES': {
        const layer = await fetchLayer(summary.id, isCompanyLayer);
        // Altura de la columna = índice de accesibilidad.
        const columns = createColumns(
          layer.companies.map((c) => ({
            id: c.id,
            name: c.name,
            countryCode: c.countryCode,
            lat: c.lat,
            lon: c.lon,
            value: c.accessibilityIndex,
          })),
        );
        const companies = new Map(layer.companies.map((company) => [company.id, company]));
        return { summary, copy, view: { kind: 'COMPANIES', columns, companies } };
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
    if (view.kind === 'POINTS' || view.kind === 'COMPANIES') scene.add(view.columns.object);
    if (view.kind === 'LINES') scene.add(view.cables);
    if (view.kind === 'COUNTRIES') scene.setCountryOverlay(view.texture);
    active.set(slotOf(layer.summary.kind), layer);
    setButtonState(layer.summary.id, 'on');
    renderLegend();
    if (narrowScreen.matches) {
      setExpanded(false);
    }
  }

  function deactivate(slot: Slot) {
    const layer = active.get(slot);
    if (!layer) return;
    const { view } = layer;
    if (view.kind === 'POINTS' || view.kind === 'COMPANIES') scene.remove(view.columns.object);
    if (view.kind === 'LINES') scene.remove(view.cables);
    if (view.kind === 'COUNTRIES') scene.setCountryOverlay(null);
    active.delete(slot);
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
    // Orden fijo por hueco: si dependiera del orden de activación, la leyenda saltaría de sitio
    // cada vez que se cambia de capa.
    const ordered = LEGEND_ORDER.map((slot) => active.get(slot)).filter((layer) => layer !== undefined);
    for (const { summary, copy, view } of ordered) {
      const block = document.createElement('div');
      block.className = 'legend-block';
      block.append(text('p', 'legend-block__title', copy.title), text('p', 'legend-block__description', copy.description));
      if (view.kind === 'POINTS') {
        const { min, max } = view.columns.range;
        block.append(scaleBar(numberFormat.format(min), numberFormat.format(max), 'Altura en escala logarítmica'));
      } else if (view.kind === 'COMPANIES') {
        const { min, max } = view.columns.range;
        block.append(scaleBar(numberFormat.format(min), numberFormat.format(max), 'Altura: índice de accesibilidad (0–100)'));
      } else if (view.kind === 'COUNTRIES') {
        const years = [...view.values.values()].map((country) => country.year);
        const span = `${Math.min(...years)}–${Math.max(...years)}`;
        block.append(scaleBar('Menos', 'Más', `Color por percentil · datos de ${span}`));
      } else {
        block.append(text('p', 'legend-block__description', `${numberFormat.format(view.count)} cables`));
      }
      const tab = RANKING_TABS[summary.id];
      if (tab) {
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'legend-block__ranking';
        open.textContent = 'Ver listado';
        open.addEventListener('click', () => {
          // En móvil el panel desplegado taparía el globo al cerrar el listado: se pliega.
          if (narrowScreen.matches) setExpanded(false);
          options.onOpenRanking(tab);
        });
        block.append(open);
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
      const columns = active.get('POINTS');
      if (columns && (columns.view.kind === 'POINTS' || columns.view.kind === 'COMPANIES')) {
        const item = columns.view.columns.itemAt(screen.clientX, screen.clientY, scene.camera, scene.canvas);
        if (item) {
          const company = columns.view.kind === 'COMPANIES' ? columns.view.companies.get(item.id) : undefined;
          return company
            ? companyHit(company, columns.summary.attribution)
            : pointHit(item, columns.copy, columns.summary.attribution);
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
    showLayer(id) {
      const entry = catalogEntries.get(id);
      const slot = entry ? slotOf(entry.summary.kind) : null;
      // Ya activa o descargándose: llamar a toggleLayer la apagaría en vez de mostrarla.
      if (!entry || !slot || !entry.summary.loaded || active.get(slot)?.summary.id === id || requested.get(slot) === id) {
        return;
      }
      void toggleLayer(entry.summary, entry.copy);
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
