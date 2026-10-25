import { Vector3 } from 'three';
import { latLonToVector3 } from '../geo/coordinates';

/**
 * Puntos intermedios sobre el gran círculo entre cada par de coordenadas de un trazado.
 * Sin esto, una recta entre dos puntos lejanos atravesaría el planeta en vez de seguir su
 * curvatura. Al interpolar entre vectores (y no entre longitudes) un cable que cruza el
 * antimeridiano (179° → -179°) toma el camino corto, no la vuelta al mundo.
 *
 * @param path pares [lon, lat]
 * @returns puntos 3D a distancia `radius` del centro
 */
export function densifyPath(path: readonly number[][], radius: number, maxStepDegrees = 1): Vector3[] {
  const maxStep = (maxStepDegrees * Math.PI) / 180;
  const points: Vector3[] = [];
  let previous: Vector3 | null = null;
  for (const [lon, lat] of path) {
    const current = latLonToVector3(lat, lon, 1);
    if (previous === null) {
      points.push(current.clone().multiplyScalar(radius));
    } else {
      const angle = previous.angleTo(current);
      const steps = Math.max(1, Math.ceil(angle / maxStep));
      for (let step = 1; step <= steps; step++) {
        points.push(slerp(previous, current, step / steps, angle).multiplyScalar(radius));
      }
    }
    previous = current;
  }
  return points;
}

/** Interpolación esférica entre dos vectores unitarios: avanza a velocidad constante por el arco. */
function slerp(from: Vector3, to: Vector3, t: number, angle: number): Vector3 {
  if (angle < 1e-6) {
    return from.clone(); // puntos casi iguales: sin(angle) ≈ 0 dividiría entre cero
  }
  const sinAngle = Math.sin(angle);
  return from
    .clone()
    .multiplyScalar(Math.sin((1 - t) * angle) / sinAngle)
    .addScaledVector(to, Math.sin(t * angle) / sinAngle);
}

/** Caja envolvente en grados, para descartar países lejanos antes del test caro. */
export interface BoundingBox {
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

/** @param rings anillos planos [lon, lat, lon, lat, ...] */
export function boundingBox(rings: readonly number[][]): BoundingBox {
  const box = { minLon: Infinity, maxLon: -Infinity, minLat: Infinity, maxLat: -Infinity };
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      box.minLon = Math.min(box.minLon, ring[i]);
      box.maxLon = Math.max(box.maxLon, ring[i]);
      box.minLat = Math.min(box.minLat, ring[i + 1]);
      box.maxLat = Math.max(box.maxLat, ring[i + 1]);
    }
  }
  return box;
}

/**
 * ¿Está el punto dentro? Regla par-impar: un rayo horizontal desde el punto corta los bordes
 * un número impar de veces si está dentro. Contando sobre todos los anillos a la vez, los
 * huecos (lagos, enclaves) y las islas de un mismo país se resuelven sin tratarlos aparte.
 */
export function containsPoint(rings: readonly number[][], lon: number, lat: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const lonI = ring[i];
      const latI = ring[i + 1];
      const lonJ = ring[j];
      const latJ = ring[j + 1];
      const crosses = latI > lat !== latJ > lat && lon < ((lonJ - lonI) * (lat - latI)) / (latJ - latI) + lonI;
      if (crosses) {
        inside = !inside;
      }
    }
  }
  return inside;
}
