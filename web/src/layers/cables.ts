import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments } from 'three';
import { densifyPath } from './geometry';
import type { GeoLine } from './types';

// Algo por encima de la superficie para que el océano no tape la línea.
const CABLE_RADIUS = 1.0015;
const FALLBACK_COLOR = '#5fd4ff';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Todos los cables en un único LineSegments: cada par de puntos consecutivos de cada tramo es
 * un segmento. Una geometría y una llamada de dibujo para ~2.000 tramos.
 */
export function createCables(lines: readonly GeoLine[]): LineSegments {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new Color();

  for (const line of lines) {
    // El color viene de un tercero: solo se usa si es un hex limpio (el backend ya lo valida;
    // aquí no se da por hecho).
    color.set(HEX_COLOR.test(line.color) ? line.color : FALLBACK_COLOR);
    // Mezcla con el cian de la interfaz: los colores originales son muy dispares y algunos grises.
    color.lerp(new Color(FALLBACK_COLOR), 0.35);
    for (const path of line.paths) {
      const points = densifyPath(path, CABLE_RADIUS);
      for (let i = 1; i < points.length; i++) {
        positions.push(...points[i - 1].toArray(), ...points[i].toArray());
        colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  const material = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  return new LineSegments(geometry, material);
}
