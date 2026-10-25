import { expect, type Page, type Route, test } from '@playwright/test';

const WEATHER_URL = '**/api/weather/current?**';

const weather = (temperatureC: number) => ({
  lat: 40.4,
  lon: -3.7,
  temperatureC,
  humidityPct: 62,
  windSpeedKmh: 14,
  windDirectionDeg: 135,
  weatherCode: 2,
  isDay: true,
  observedAt: '2026-10-25T12:15',
});

const fulfillWeather = (route: Route, temperatureC: number) =>
  route.fulfill({ contentType: 'application/json', body: JSON.stringify(weather(temperatureC)) });

// Catálogo de capas vacío: estos tests no deben depender de que haya un backend real.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/layers', (route) => route.fulfill({ json: [] }));
});

async function openGlobe(page: Page): Promise<{ x: number; y: number }> {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });
  const { width, height } = page.viewportSize()!;
  return { x: width / 2, y: height / 2 }; // el centro de la pantalla siempre cae sobre el globo
}

const panel = (page: Page) => page.locator('#weather-panel');
const field = (page: Page, name: string) => page.locator(`[data-field="${name}"]`);

test('clicking the globe opens the panel with the weather of that point', async ({ page }) => {
  const requested: URL[] = [];
  await page.route(WEATHER_URL, (route) => {
    requested.push(new URL(route.request().url()));
    return fulfillWeather(route, 18.4);
  });
  const center = await openGlobe(page);

  await page.mouse.click(center.x, center.y);

  await expect(field(page, 'temperature')).toHaveText('18');
  await expect(field(page, 'condition')).toHaveText('Parcialmente nuboso · de día');
  await expect(field(page, 'wind')).toHaveText('14 km/h del SE');
  await expect(field(page, 'humidity')).toHaveText('62 %');
  await expect(field(page, 'coords')).toHaveText(/^\d+\.\d{2}° [NS]  \d+\.\d{2}° [EO]$/);
  await expect(panel(page).getByRole('link', { name: 'Open-Meteo' })).toBeVisible();

  expect(requested).toHaveLength(1);
  const lat = Number(requested[0].searchParams.get('lat'));
  const lon = Number(requested[0].searchParams.get('lon'));
  expect(Math.abs(lat)).toBeLessThanOrEqual(90);
  expect(Math.abs(lon)).toBeLessThanOrEqual(180);
});

test('dragging to rotate the globe does not open the panel', async ({ page }) => {
  let requests = 0;
  await page.route(WEATHER_URL, (route) => {
    requests++;
    return fulfillWeather(route, 18);
  });
  const center = await openGlobe(page);

  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 120, center.y + 30, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);

  await expect(panel(page)).toBeHidden();
  expect(requests).toBe(0);
});

test('shows a readable message when the weather service is down', async ({ page }) => {
  await page.route(WEATHER_URL, (route) => route.fulfill({ status: 503, body: '' }));
  const center = await openGlobe(page);

  await page.mouse.click(center.x, center.y);

  await expect(field(page, 'status')).toHaveText(/no responde/);
  await expect(field(page, 'readings')).toBeHidden();
});

test('a slow answer to an earlier click never overwrites a newer one', async ({ page }) => {
  let calls = 0;
  await page.route(WEATHER_URL, async (route) => {
    calls++;
    if (calls === 1) {
      await new Promise((resolve) => setTimeout(resolve, 1_500)); // el primer clic responde tarde
      return fulfillWeather(route, 11).catch(() => undefined); // el navegador ya la canceló
    }
    return fulfillWeather(route, 22);
  });
  const center = await openGlobe(page);

  await page.mouse.click(center.x, center.y);
  await page.mouse.click(center.x + 40, center.y - 40);

  await expect(field(page, 'temperature')).toHaveText('22');
  await page.waitForTimeout(2_000); // tiempo de sobra para que llegue (o no) la respuesta lenta
  await expect(field(page, 'temperature')).toHaveText('22');
});

test('Escape closes the panel', async ({ page }) => {
  await page.route(WEATHER_URL, (route) => fulfillWeather(route, 18));
  const center = await openGlobe(page);
  await page.mouse.click(center.x, center.y);
  await expect(panel(page)).toBeVisible();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
});

test('shows the coordinates under the mouse cursor', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch screens have no hover');
  const center = await openGlobe(page);
  const readout = page.locator('#cursor-readout');

  await page.mouse.move(center.x, center.y);
  await expect(readout).toHaveText(/° [NS]  .*° [EO]$/);

  await page.mouse.move(5, center.y); // fuera del globo, sobre las estrellas
  await expect(readout).toHaveText('Pasa el cursor por el globo');
});
