import { CanvasTexture, Color, SRGBColorSpace } from 'three';
import type { CountryShape } from './countries';
import { percentileRanks, rampColor } from './scale';
import type { CountryValue } from './types';

// Misma proporción 2:1 que las texturas de la Tierra: un píxel del canvas cae sobre el mismo
// sitio del globo que el píxel equivalente de la foto de NASA.
const WIDTH = 4096;
const HEIGHT = 2048;
const FILL_ALPHA = 0.78;
const BORDER_COLOR = 'rgba(170, 220, 255, 0.45)';

/**
 * Pinta la coropleta (países coloreados según su valor) en un canvas equirectangular y lo
 * devuelve como textura para el shader de la Tierra. Dibujar en 2D y envolver la esfera con el
 * resultado es mucho más simple que triangular 242 polígonos curvos en 3D.
 *
 * El color sale del percentil, no del valor: un país muy por encima del resto no deja a todos
 * los demás del mismo color oscuro.
 */
export function paintCountryOverlay(shapes: readonly CountryShape[], values: readonly CountryValue[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('2D canvas not available');
  }

  const ranks = percentileRanks(values.map((country) => country.value));
  const fillByIso3 = new Map<string, string>();
  const color = new Color();
  values.forEach((country, i) => {
    rampColor(ranks[i], color);
    fillByIso3.set(country.iso3, `rgba(${color.r * 255}, ${color.g * 255}, ${color.b * 255}, ${FILL_ALPHA})`);
  });

  context.lineWidth = 1.5;
  context.lineJoin = 'round';
  context.strokeStyle = BORDER_COLOR;
  for (const shape of shapes) {
    context.beginPath();
    for (const ring of shape.rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = ((ring[i] + 180) / 360) * WIDTH;
        const y = ((90 - ring[i + 1]) / 180) * HEIGHT;
        if (i === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }
      context.closePath();
    }
    const fill = fillByIso3.get(shape.iso3);
    if (fill) {
      context.fillStyle = fill;
      context.fill('evenodd'); // evenodd: los huecos del polígono (lagos, enclaves) quedan sin pintar
    }
    context.stroke(); // fronteras de todos los países, tengan dato o no
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
