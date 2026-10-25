import { expect, type Page, test } from '@playwright/test';

const DAYLIGHT_OVER_AMERICAS = '2026-10-25T17:30:00Z';

/**
 * Desplaza el reloj de la página a una hora fija sin congelarlo ni tocar temporizadores.
 * (page.clock también falsea los temporizadores del navegador y volvía estos tests lentos e inestables.)
 */
async function shiftClockTo(page: Page, isoTime: string): Promise<void> {
  await page.addInitScript((target) => {
    const RealDate = Date;
    const offset = new RealDate(target).getTime() - RealDate.now();
    class ShiftedDate extends RealDate {
      constructor(...args: ConstructorParameters<typeof Date>) {
        if (args.length === 0) super(RealDate.now() + offset);
        else super(...args);
      }
      static now() {
        return RealDate.now() + offset;
      }
    }
    globalThis.Date = ShiftedDate as DateConstructor;
  }, isoTime);
}

// La página pide el catálogo de capas al arrancar. Estos tests son del globo, no de las capas: sin
// esto dependerían de que hubiera un backend detrás del proxy (en el CI de frontend no lo hay, y
// el 502 resultante aparece como error de consola).
test.beforeEach(async ({ page }) => {
  await page.route('**/api/layers', (route) => route.fulfill({ json: [] }));
});

/** Recoge errores de consola y excepciones no capturadas de la página. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

test('renders the globe without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');

  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });
  const canvas = page.locator('#app canvas');
  await expect(canvas).toBeVisible();
  const viewport = page.viewportSize()!;
  const box = (await canvas.boundingBox())!;
  expect(box.width).toBeCloseTo(viewport.width, 0);
  expect(box.height).toBeCloseTo(viewport.height, 0);
  expect(errors).toEqual([]);
});

/**
 * Brillo medio (0-255) del cuadrado central de una captura, que es donde está el globo.
 * Se decodifica el PNG en el propio navegador para no añadir una dependencia de imágenes.
 */
async function centerBrightness(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const size = Math.floor(Math.min(image.width, image.height) * 0.3);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
    return sum / (data.length / 4);
  }, png.toString('base64'));
}

test('actually draws the lit planet (not a black or empty canvas)', async ({ page }) => {
  // Hora fija con América de día frente a la cámara: el resultado no depende de cuándo corre el CI.
  await shiftClockTo(page, DAYLIGHT_OVER_AMERICAS);
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });
  await page.waitForTimeout(2_000); // fundido de entrada

  // Océano de día ≈ 40-60 de brillo medio; un globo negro o ausente se queda por debajo de 5.
  const brightness = await centerBrightness(page, await page.screenshot());
  expect(brightness).toBeGreaterThan(20);
});

test('shows a readable message when a texture cannot be loaded', async ({ page }) => {
  await page.route('**/textures/earth-night.jpg', (route) => route.abort());
  await page.goto('/');

  await expect(page.locator('.fatal-error')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#app')).not.toHaveClass(/ready/);
});

test('shows a readable message when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      if (type.startsWith('webgl')) return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...args);
    } as typeof original;
  });
  await page.goto('/');

  await expect(page.locator('.fatal-error')).toBeVisible({ timeout: 30_000 });
});

test('survives a GPU context loss and recovers', async ({ page }) => {
  const errors = collectErrors(page);
  await shiftClockTo(page, DAYLIGHT_OVER_AMERICAS);
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });

  const restored = await page.evaluate(async () => {
    const canvas = document.querySelector('#app canvas') as HTMLCanvasElement;
    const gl = canvas.getContext('webgl2')!;
    const extension = gl.getExtension('WEBGL_lose_context')!;
    extension.loseContext();
    await new Promise((resolve) => setTimeout(resolve, 500));
    extension.restoreContext();
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    return !gl.isContextLost();
  });

  expect(restored).toBe(true);
  expect(await centerBrightness(page, await page.screenshot())).toBeGreaterThan(20);
  expect(errors.filter((e) => !e.includes('CONTEXT_LOST'))).toEqual([]);
});

test('keeps working after resizing to a tiny window and back', async ({ page }) => {
  const errors = collectErrors(page);
  await shiftClockTo(page, DAYLIGHT_OVER_AMERICAS);
  await page.goto('/');
  await expect(page.locator('#app')).toHaveClass(/ready/, { timeout: 30_000 });

  await page.setViewportSize({ width: 1, height: 1 });
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.waitForTimeout(800);

  expect(await centerBrightness(page, await page.screenshot())).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});
