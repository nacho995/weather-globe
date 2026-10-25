import type { LatLon } from './coordinates';

/**
 * "40.42° N  3.70° O". El hemisferio va en letra y no en signo: así lo lee una persona.
 */
export function formatLatLon({ lat, lon }: LatLon, decimals = 2): string {
  const latText = `${Math.abs(lat).toFixed(decimals)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lonText = `${Math.abs(lon).toFixed(decimals)}° ${lon >= 0 ? 'E' : 'O'}`;
  return `${latText}  ${lonText}`;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const;

/** Rumbo de 8 puntos para un ángulo en grados (0 = norte, sentido horario). */
export function compassPoint(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  // Cada rumbo ocupa 45°, centrado en su ángulo: el N va de 337,5° a 22,5°.
  return COMPASS_POINTS[Math.round(normalized / 45) % COMPASS_POINTS.length];
}
