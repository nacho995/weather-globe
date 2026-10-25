import { Vector3 } from 'three';

/** El globo mide 1 unidad de radio: todo lo demás se expresa relativo a él. */
export const EARTH_RADIUS = 1;

const DEG_TO_RAD = Math.PI / 180;

/**
 * Convierte latitud/longitud (grados) en un punto 3D sobre una esfera centrada en el origen.
 *
 * Coincide con cómo SphereGeometry de three.js reparte una textura equirectangular:
 * longitud 0 (Greenwich) cae en +X, longitud -90 (América) en +Z y el polo norte en +Y.
 * Si este mapeo no coincidiera con el de la textura, cada marcador saldría desplazado.
 */
export function latLonToVector3(lat: number, lon: number, radius = EARTH_RADIUS, target = new Vector3()): Vector3 {
  const polar = (90 - lat) * DEG_TO_RAD; // ángulo desde el polo norte
  const azimuth = (lon + 180) * DEG_TO_RAD;
  return target.set(
    -radius * Math.sin(polar) * Math.cos(azimuth),
    radius * Math.cos(polar),
    radius * Math.sin(polar) * Math.sin(azimuth),
  );
}
