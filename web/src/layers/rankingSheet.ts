import { fetchLayer } from './client';
import { copyFor } from './copy';
import { companyHit, type LayerHit, pointHit } from './hits';
import { type HiringCompany, isCompanyLayer, isPointLayer } from './types';

export type RankingTab = 'relevant' | 'accessible';

/** Criterios de orden del listado de empresas que contratan. */
export type HiringCriterion = 'index' | 'junior' | 'spain' | 'stack' | 'engineering';

const CRITERIA: ReadonlyArray<{ id: HiringCriterion; label: string; value(company: HiringCompany): number }> = [
  { id: 'index', label: 'Índice', value: (c) => c.accessibilityIndex },
  { id: 'junior', label: 'Junior', value: (c) => c.juniorRoles },
  { id: 'spain', label: 'España / remoto', value: (c) => c.spainOrRemoteRoles },
  { id: 'stack', label: 'Tu stack', value: (c) => c.stackRoles },
  { id: 'engineering', label: 'Ofertas', value: (c) => c.engineeringRoles },
];

/** Ordena de mayor a menor por un criterio; a igualdad, por índice y luego por nombre (orden estable). */
export function sortHiring(companies: readonly HiringCompany[], criterion: HiringCriterion): HiringCompany[] {
  const value = CRITERIA.find((c) => c.id === criterion)?.value ?? ((c: HiringCompany) => c.accessibilityIndex);
  return [...companies].sort(
    (a, b) => value(b) - value(a) || b.accessibilityIndex - a.accessibilityIndex || a.name.localeCompare(b.name),
  );
}

const RELEVANT_LIMIT = 25;
const RELEVANT_LAYER = 'software-companies';
const HIRING_LAYER = 'hiring-companies';
const integer = new Intl.NumberFormat('es-ES');

export interface RankingSheet {
  open(tab: RankingTab): void;
  close(): void;
}

export interface RankingHandlers {
  /** Fila elegida: mostrar su ficha y llevar el globo hasta ella. */
  onSelect(hit: LayerHit): void;
  /** Se muestra una pestaña: activar en el globo la capa que le corresponde. */
  onTabShown(layerId: string): void;
}

/**
 * Hoja lateral con los listados de empresas: las más relevantes (por plantilla) y las más
 * accesibles (por índice o por cualquiera de sus criterios).
 */
export function createRankingSheet(handlers: RankingHandlers): RankingSheet {
  const sheet = requireElement('#ranking-sheet');
  const list = requireElement<HTMLOListElement>('[data-field="ranking-list"]', sheet);
  const status = requireElement('[data-field="ranking-status"]', sheet);
  const criteriaBar = requireElement('[data-field="ranking-criteria"]', sheet);
  const footnote = requireElement('[data-field="ranking-footnote"]', sheet);
  const tabs = new Map<RankingTab, HTMLButtonElement>(
    (['relevant', 'accessible'] as const).map((tab) => [tab, requireElement<HTMLButtonElement>(`[data-tab="${tab}"]`, sheet)]),
  );
  let currentTab: RankingTab = 'relevant';
  let criterion: HiringCriterion = 'index';
  // Cada render se numera: si llega tarde la respuesta de una pestaña que ya no está a la vista, se descarta.
  let renderId = 0;

  for (const [tab, button] of tabs) {
    button.addEventListener('click', () => show(tab));
  }
  for (const { id, label } of CRITERIA) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'ranking-chip';
    chip.dataset.criterion = id;
    chip.textContent = label;
    chip.addEventListener('click', () => {
      criterion = id;
      void render();
    });
    criteriaBar.append(chip);
  }
  requireElement('.ranking__close', sheet).addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !sheet.hidden) close();
  });

  function show(tab: RankingTab) {
    currentTab = tab;
    sheet.hidden = false;
    document.body.classList.add('ranking-open');
    handlers.onTabShown(tab === 'relevant' ? RELEVANT_LAYER : HIRING_LAYER);
    void render();
  }

  function close() {
    sheet.hidden = true;
    document.body.classList.remove('ranking-open');
  }

  async function render() {
    const id = ++renderId;
    for (const [tab, button] of tabs) {
      button.setAttribute('aria-selected', String(tab === currentTab));
    }
    criteriaBar.hidden = currentTab !== 'accessible';
    for (const chip of criteriaBar.querySelectorAll<HTMLButtonElement>('.ranking-chip')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.criterion === criterion));
    }
    list.replaceChildren();
    status.textContent = 'Cargando…';
    status.hidden = false;
    try {
      const rows = currentTab === 'relevant' ? await relevantRows() : await accessibleRows();
      if (id !== renderId) return;
      status.hidden = true;
      list.replaceChildren(...rows);
    } catch {
      if (id !== renderId) return;
      status.textContent = 'No se pudo cargar el listado. Inténtalo de nuevo en un momento.';
    }
  }

  async function relevantRows(): Promise<HTMLLIElement[]> {
    const layer = await fetchLayer(RELEVANT_LAYER, isPointLayer);
    const copy = copyFor(RELEVANT_LAYER, '', '');
    footnote.textContent = `Por plantilla, según ${layer.info.attribution}. ${copy.note ?? ''}`;
    return [...layer.points]
      .sort((a, b) => b.value - a.value)
      .slice(0, RELEVANT_LIMIT)
      .map((item, i) =>
        row(i + 1, item.name, item.countryCode, `${integer.format(item.value)} empleados`, () =>
          handlers.onSelect(pointHit(item, copy, layer.info.attribution)),
        ),
      );
  }

  async function accessibleRows(): Promise<HTMLLIElement[]> {
    const layer = await fetchLayer(HIRING_LAYER, isCompanyLayer);
    footnote.textContent =
      'Índice aproximado: cuenta puertas abiertas (ofertas de ingeniería junior, en España o remoto desde Europa y ' +
      'con Python, TypeScript, Java o .NET), no lo difícil que es el proceso. Fuente: portales públicos de ' +
      'Greenhouse, Lever y Ashby.';
    return sortHiring(layer.companies, criterion).map((company, i) =>
      row(
        i + 1,
        company.name,
        `${company.city} · ${company.countryCode}`,
        `Índice ${Math.round(company.accessibilityIndex)} · ${company.juniorRoles} junior · ` +
          `${company.spainOrRemoteRoles} España/remoto · ${company.stackRoles} tu stack`,
        () => handlers.onSelect(companyHit(company, layer.info.attribution)),
      ),
    );
  }

  return { open: show, close };
}

function row(rank: number, name: string, place: string, metrics: string, onSelect: () => void): HTMLLIElement {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ranking-row';
  const position = document.createElement('span');
  position.className = 'ranking-row__rank';
  position.textContent = String(rank);
  const body = document.createElement('span');
  body.className = 'ranking-row__body';
  const title = document.createElement('span');
  title.className = 'ranking-row__name';
  title.textContent = name;
  const where = document.createElement('span');
  where.className = 'ranking-row__place';
  where.textContent = place;
  const numbers = document.createElement('span');
  numbers.className = 'ranking-row__metrics';
  numbers.textContent = metrics;
  body.append(title, where, numbers);
  button.append(position, body);
  button.addEventListener('click', onSelect);
  item.append(button);
  return item;
}

function requireElement<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Ranking sheet element not found: ${selector}`);
  }
  return element;
}
