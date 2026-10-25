import { Vector3 } from 'three';

/** El globo mide 1 unidad de radio: todo lo demás se expresa relativo a él. */
export const EARTH_RADIUS = 1;

/** Latitud y longitud en grados: latitud en [-90, 90], longitud en [-180, 180). */
export interface LatLon {
  lat: number;
  lon: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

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

/**
 * Inversa de latLonToVector3: punto 3D → latitud/longitud. Vale para cualquier radio, porque solo
 * importa la dirección del punto respecto al centro.
 */
export function vector3ToLatLon(point: Vector3): LatLon {
  // El clamp evita un NaN: por redondeo, y/radio puede salir 1.0000000002 y acos(>1) no existe.
  const cosPolar = Math.min(1, Math.max(-1, point.y / point.length()));
  const lat = 90 - Math.acos(cosPolar) * RAD_TO_DEG;
  // atan2(z, -x) recupera el azimut que usa latLonToVector3; restando 180 vuelve a ser longitud.
  const lon = Math.atan2(point.z, -point.x) * RAD_TO_DEG - 180;
  return { lat, lon: lon < -180 ? lon + 360 : lon };
}
