import { Color } from 'three';

/**
 * Escala logarítmica a [0, 1]. Los valores abarcan varios órdenes de magnitud (de 1 a 352.600
 * empleados): con una escala lineal, casi todas las columnas serían planas al lado de la mayor.
 */
export function logScale(values: readonly number[]): (value: number) => number {
  // reduce y no Math.max(...values): el spread de 5.000+ argumentos puede desbordar la pila.
  const max = values.reduce((largest, value) => Math.max(largest, value), 0);
  const denominator = Math.log1p(max);
  return (value) => (denominator === 0 ? 0 : Math.log1p(Math.max(value, 0)) / denominator);
}

/**
 * Percentil de cada valor dentro del conjunto, en [0, 1]: 0 el menor, 1 el mayor.
 * Robusto a valores extremos: un país muy por encima del resto no aplasta al resto del mapa
 * en el mismo color, como pasaría escalando por el valor. Los empates comparten percentil.
 */
export function percentileRanks(values: readonly number[]): number[] {
  if (values.length <= 1) {
    return values.map(() => 1);
  }
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = new Array<number>(values.length);
  for (let start = 0; start < order.length; ) {
    let end = start;
    while (end + 1 < order.length && order[end + 1].value === order[start].value) {
      end++;
    }
    const sharedRank = (start + end) / 2 / (values.length - 1); // empates: rango medio
    for (let i = start; i <= end; i++) {
      ranks[order[i].index] = sharedRank;
    }
    start = end + 1;
  }
  return ranks;
}

const RAMP = ['#0d2c4d', '#1764a3', '#2fa6d8', '#7fe0f5', '#e8fbff'].map((hex) => new Color(hex));

/** Rampa secuencial azul → cian → blanco para t en [0, 1]. Escribe en `target` para no crear objetos. */
export function rampColor(t: number, target = new Color()): Color {
  const clamped = Math.min(1, Math.max(0, t));
  const position = clamped * (RAMP.length - 1);
  const index = Math.min(Math.floor(position), RAMP.length - 2);
  return target.copy(RAMP[index]).lerp(RAMP[index + 1], position - index);
}

/** Gradiente CSS de la misma rampa, para la leyenda. */
export const RAMP_CSS_GRADIENT = `linear-gradient(90deg, ${RAMP.map((color) => `#${color.getHexString()}`).join(', ')})`;
