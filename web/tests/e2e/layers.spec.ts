import { expect, type Page, test } from '@playwright/test';

const summary = (id: string, kind: string, items: number, loaded = true) => ({
  id,
  kind,
  title: id,
  metric: 'metric',
  attribution: `Source of ${id}`,
  note: null,
  loaded,
  fetchedAt: loaded ? '2026-10-25T06:00:00Z' : null,
  items,
});

const CATALOG = [
  summary('ai-research', 'POINTS', 1),
  summary('software-companies', 'POINTS', 1),
  summary('datacenters', 'POINTS', 0, false),
  summary('submarine-cables', 'LINES', 1),
  summary('rnd-spending', 'COUNTRIES', 2),
];

const info = (id: string, kind: string) => ({ id, kind, attribution: `Source of ${id}`, note: null });

const pointLayer = (id: string, lat: number, lon: number, name: string, value: number) => ({
  info: info(id, 'POINTS'),
  points: [{ id: 'p1', name, countryCode: 'XX', lat, lon, value }],
});

const CABLES = {
  info: info('submarine-cables', 'LINES'),
  lines: [
    {
      id: 'marea',
      name: 'MAREA',
      color: '#ff8800',
      paths: [
        [
          [-2.9, 43.3],
          [-76, 36.8],
        ],
      ],
    },
  ],
};

const RND = {
  info: info('rnd-spending', 'COUNTRIES'),
  countries: [
    { iso3: 'ESP', name: 'Spain', value: 1.49, year: 2023 },
    { iso3: 'ISR', name: 'Israel', value: 6.35, year: 2023 },
  ],
};

async function mockLayers(page: Page, layers: Record<string, unknown>) {
  await page.route('**/api/layers', (route) => route.fulfill({ json: CATALOG }));
  for (const [id, body] of Object.entries(layers)) {
    await page.route(`**/api/layers/${id}`, (route) => route.fulfill({ json: body }));
  }
}

async function openGlobe(page: Page) {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });
  await expect(page.locator('.layer-option').first()).toBeAttached();
}

const option = (page: Page, id: string) => page.locator(`.layer-option[data-layer="${id}"]`);

async function expandPanelIfCollapsed(page: Page) {
  if ((await page.locator('.layers__toggle').getAttribute('aria-expanded')) === 'false') {
    await page.locator('.layers__toggle').click();
  }
}

test('lists the catalog grouped and disables layers without data', async ({ page }) => {
  await mockLayers(page, {});
  await openGlobe(page);
  await expandPanelIfCollapsed(page);

  await expect(page.locator('.layers__group')).toHaveText(['Investigación', 'Industria', 'Infraestructura', 'Países']);
  await expect(option(page, 'ai-research')).toContainText('Investigación en IA');
  await expect(option(page, 'datacenters')).toBeDisabled();
  await expect(option(page, 'datacenters')).toContainText('sin datos');
});

test('only one point layer at a time, while cables and countries can be combined with it', async ({ page }) => {
  await mockLayers(page, {
    'ai-research': pointLayer('ai-research', 10, 10, 'Lab', 5),
    'software-companies': pointLayer('software-companies', 20, 20, 'Corp', 1000),
    'submarine-cables': CABLES,
    'rnd-spending': RND,
  });
  await openGlobe(page);

  for (const id of ['ai-research', 'submarine-cables', 'rnd-spending', 'software-companies']) {
    await expandPanelIfCollapsed(page);
    await option(page, id).click();
    await expect(option(page, id)).toHaveAttribute('aria-pressed', 'true');
  }

  await expect(option(page, 'ai-research')).toHaveAttribute('aria-pressed', 'false');
  const legend = page.locator('[data-field="legend"]');
  await expect(legend.locator('.legend-block__title')).toHaveText(['Empresas tecnológicas', 'Cables submarinos', 'Gasto en I+D']);
  await expect(legend).toContainText('Fuente: Source of software-companies');
  await expect(legend).toContainText('Datos editados por la comunidad');
});

test('clicking a column shows that element instead of the weather', async ({ page }) => {
  let weatherRequests = 0;
  await page.route('**/api/weather/current?**', (route) => {
    weatherRequests++;
    return route.fulfill({ status: 503, body: '' });
  });
  await mockLayers(page, {});
  await openGlobe(page);
  const { width, height } = page.viewportSize()!;

  // Para el giro automático (un toque sin moverse sobre las estrellas) y lee qué coordenada
  // hay justo en el centro de la pantalla.
  await page.mouse.click(4, height - 4);
  await page.mouse.move(width / 2, height / 2);
  const readout = await page.locator('#cursor-readout').textContent();
  const [, lat, ns, lon, eo] = /([\d.]+)° ([NS])\s+([\d.]+)° ([EO])/.exec(readout ?? '')!;
  const center = { lat: Number(lat) * (ns === 'S' ? -1 : 1), lon: Number(lon) * (eo === 'O' ? -1 : 1) };

  await page.route('**/api/layers/ai-research', (route) =>
    route.fulfill({ json: pointLayer('ai-research', center.lat, center.lon, 'Test Institute', 42) }),
  );
  await expandPanelIfCollapsed(page);
  await option(page, 'ai-research').click();
  await expect(option(page, 'ai-research')).toHaveAttribute('aria-pressed', 'true');

  await page.mouse.click(width / 2, height / 2);

  await expect(page.locator('#weather-panel-title')).toHaveText('Investigación en IA');
  await expect(page.locator('[data-field="item-name"]')).toHaveText('Test Institute');
  await expect(page.locator('[data-field="item-value"]')).toHaveText('42 artículos muy citados');
  await expect(page.locator('[data-field="item-source"]')).toHaveText('Fuente: Source of ai-research');
  expect(weatherRequests).toBe(0);
});

test('a failed layer download shows a message and leaves the layer off', async ({ page }) => {
  await mockLayers(page, {});
  await page.route('**/api/layers/ai-research', (route) => route.fulfill({ status: 503, body: '' }));
  await openGlobe(page);
  await expandPanelIfCollapsed(page);

  await option(page, 'ai-research').click();

  await expect(page.locator('[data-field="layers-error"]')).toContainText('No se pudo cargar «Investigación en IA»');
  await expect(option(page, 'ai-research')).toHaveAttribute('aria-pressed', 'false');
});

test('switching layers while one is still downloading keeps only the last choice', async ({ page }) => {
  await mockLayers(page, { 'software-companies': pointLayer('software-companies', 20, 20, 'Corp', 1000) });
  await page.route('**/api/layers/ai-research', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.fulfill({ json: pointLayer('ai-research', 10, 10, 'Lab', 5) }).catch(() => undefined);
  });
  await openGlobe(page);
  await expandPanelIfCollapsed(page);

  await option(page, 'ai-research').click(); // tarda 1,5 s
  await option(page, 'software-companies').click(); // responde enseguida
  await page.waitForTimeout(2_500);

  await expect(option(page, 'software-companies')).toHaveAttribute('aria-pressed', 'true');
  await expect(option(page, 'ai-research')).toHaveAttribute('aria-pressed', 'false');
});

test('the catalog failing does not break the globe', async ({ page }) => {
  await page.route('**/api/layers', (route) => route.fulfill({ status: 503, body: '' }));
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });
  await expandPanelIfCollapsed(page);

  await expect(page.locator('[data-field="layers-error"]')).toContainText('no están disponibles');
});

test('on phones the panel starts collapsed and folds itself after choosing a layer', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile-only behaviour');
  await mockLayers(page, { 'rnd-spending': RND });
  await openGlobe(page);
  const toggle = page.locator('.layers__toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  await toggle.click();
  await option(page, 'rnd-spending').click();

  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(option(page, 'rnd-spending')).toHaveAttribute('aria-pressed', 'true');
});
