import { expect, type Page, test } from '@playwright/test';

const summary = (id: string, kind: string, items: number) => ({
  id,
  kind,
  title: id,
  metric: 'metric',
  attribution: `Source of ${id}`,
  note: null,
  loaded: true,
  fetchedAt: '2026-10-25T06:00:00Z',
  items,
});

const CATALOG = [summary('software-companies', 'POINTS', 2), summary('hiring-companies', 'COMPANIES', 3)];

const info = (id: string, kind: string) => ({ id, kind, attribution: `Source of ${id}`, note: null });

const SOFTWARE = {
  info: info('software-companies', 'POINTS'),
  points: [
    { id: 'small', name: 'Small Soft', countryCode: 'ES', lat: 40.4, lon: -3.7, value: 900 },
    { id: 'big', name: 'Big Corp', countryCode: 'US', lat: 47.6, lon: -122.3, value: 220_000 },
  ],
};

const company = (id: string, name: string, accessibilityIndex: number, juniorRoles: number) => ({
  id,
  name,
  city: 'Madrid',
  countryCode: 'ES',
  lat: 40.4,
  lon: -3.7,
  careersUrl: `https://jobs.lever.co/${id}`,
  openRoles: 40,
  engineeringRoles: 20,
  juniorRoles,
  spainOrRemoteRoles: 5,
  stackRoles: 8,
  stack: { python: 3, typescript: 4, java: 1, dotnet: 0 },
  accessibilityIndex,
});

const HIRING = {
  info: info('hiring-companies', 'COMPANIES'),
  companies: [company('mid', 'Mid Labs', 55, 1), company('top', 'Top Systems', 88, 2), company('junior', 'Junior Friendly', 40, 9)],
};

async function openGlobe(page: Page) {
  await page.route('**/api/layers', (route) => route.fulfill({ json: CATALOG }));
  await page.route('**/api/layers/software-companies', (route) => route.fulfill({ json: SOFTWARE }));
  await page.route('**/api/layers/hiring-companies', (route) => route.fulfill({ json: HIRING }));
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });
  await expect(page.locator('.layer-option').first()).toBeAttached();
}

async function expandPanelIfCollapsed(page: Page) {
  if ((await page.locator('.layers__toggle').getAttribute('aria-expanded')) === 'false') {
    await page.locator('.layers__toggle').click();
  }
}

/** Activa la capa de empresas que contratan y abre su listado desde la leyenda. */
async function openHiringRanking(page: Page) {
  await expandPanelIfCollapsed(page);
  const option = page.locator('.layer-option[data-layer="hiring-companies"]');
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await expandPanelIfCollapsed(page); // en móvil el panel se pliega al elegir capa
  await page.locator('.legend-block__ranking').click();
}

/** Coordenadas que marca la barra superior con el cursor en (x, y). */
async function latLonAt(page: Page, x: number, y: number): Promise<{ lat: number; lon: number }> {
  const element = page.locator('#cursor-readout');
  const before = (await element.textContent()) ?? '';
  await page.mouse.move(x, y);
  // La lectura se actualiza como mucho una vez por fotograma: se espera a que cambie.
  await expect(element).not.toHaveText(before);
  const readout = (await element.textContent()) ?? '';
  const [, lat, ns, lon, eo] = /([\d.]+)° ([NS])\s+([\d.]+)° ([EO])/.exec(readout) ?? [];
  expect(lat, `no coordinates under the cursor: "${readout}"`).toBeDefined();
  return { lat: Number(lat) * (ns === 'S' ? -1 : 1), lon: Number(lon) * (eo === 'O' ? -1 : 1) };
}

const sheet = (page: Page) => page.locator('#ranking-sheet');
const rowNames = (page: Page) => sheet(page).locator('.ranking-row__name');

test('the hiring layer opens the most accessible list, sortable by each criterion', async ({ page }) => {
  await openGlobe(page);
  await openHiringRanking(page);

  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByRole('tab', { name: 'Más accesibles' })).toHaveAttribute('aria-selected', 'true');
  await expect(rowNames(page)).toHaveText(['Top Systems', 'Mid Labs', 'Junior Friendly']);

  await sheet(page).getByRole('button', { name: 'Junior', exact: true }).click();

  await expect(rowNames(page)).toHaveText(['Junior Friendly', 'Top Systems', 'Mid Labs']);
  await expect(sheet(page).getByRole('button', { name: 'Junior', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('choosing a company shows its card with a link to its job board', async ({ page }) => {
  await openGlobe(page);
  await openHiringRanking(page);

  await sheet(page).getByRole('button', { name: /Top Systems/ }).click();

  await expect(page.locator('#weather-panel-title')).toHaveText('Contratando ahora');
  await expect(page.locator('[data-field="item-name"]')).toHaveText('Top Systems');
  await expect(page.locator('[data-field="item-value"]')).toHaveText('Índice 88,0 de 100');
  const link = page.locator('[data-field="item-link"]');
  await expect(link).toHaveText('Ver ofertas de Top Systems ↗');
  await expect(link).toHaveAttribute('href', 'https://jobs.lever.co/top');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

test('choosing a company flies the camera to it without changing the zoom', async ({ page, isMobile }) => {
  // La comprobación lee las coordenadas bajo el ratón, y en pantallas táctiles no hay lectura de cursor.
  test.skip(isMobile, 'needs the mouse cursor readout');
  await openGlobe(page);
  await openHiringRanking(page);

  await sheet(page).getByRole('button', { name: /Top Systems/ }).click();
  await page.waitForTimeout(1_800); // el vuelo dura 1,2 s

  const { width, height } = page.viewportSize()!;
  const center = await latLonAt(page, width / 2, height / 2);
  expect(Math.abs(center.lat - 40.4)).toBeLessThan(2);
  expect(Math.abs(center.lon - -3.7)).toBeLessThan(2);
  // Con el zoom de partida, un cuarto de pantalla más arriba son decenas de grados; si la cámara
  // se hubiera pegado al planeta serían uno o dos.
  const above = await latLonAt(page, width / 2, height / 2 - height / 4);
  expect(above.lat - center.lat).toBeGreaterThan(10);
});

test('the most relevant tab lists by headcount and switches the globe to that layer', async ({ page }) => {
  await openGlobe(page);
  await openHiringRanking(page);

  await sheet(page).getByRole('tab', { name: 'Más relevantes' }).click();

  await expect(rowNames(page)).toHaveText(['Big Corp', 'Small Soft']);
  await expect(sheet(page).locator('[data-field="ranking-criteria"]')).toBeHidden();
  await expect(page.locator('.layer-option[data-layer="software-companies"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.layer-option[data-layer="hiring-companies"]')).toHaveAttribute('aria-pressed', 'false');
});

test('a failed list download shows a message instead of an empty sheet', async ({ page }) => {
  await openGlobe(page);
  await page.route('**/api/layers/software-companies', (route) => route.fulfill({ status: 503, body: '' }));
  await openHiringRanking(page);

  await sheet(page).getByRole('tab', { name: 'Más relevantes' }).click();

  await expect(sheet(page).locator('[data-field="ranking-status"]')).toHaveText(/No se pudo cargar el listado/);
  await expect(rowNames(page)).toHaveCount(0);
});

test('the close button and Escape hide the list', async ({ page }) => {
  await openGlobe(page);
  await openHiringRanking(page);

  await sheet(page).getByRole('button', { name: 'Cerrar listado' }).click();
  await expect(sheet(page)).toBeHidden();

  await expandPanelIfCollapsed(page);
  await page.locator('.legend-block__ranking').click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
});
