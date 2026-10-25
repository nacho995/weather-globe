/**
 * Punto subsolar: el lugar de la Tierra donde el sol está justo en el cénit en un instante dado.
 *
 * Fórmula de baja precisión del Astronomical Almanac (error < 0.1° hasta ~2050), más que de sobra
 * para dibujar la línea día/noche. Verificada contra solsticios, el equinoccio del 20/03/2026
 * (14:46 UTC) y la ecuación del tiempo.
 */
export interface LatLon {
  lat: number;
  lon: number;
}

const DEG = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const UNIX_EPOCH_JULIAN_DAY = 2_440_587.5;
const J2000_JULIAN_DAY = 2_451_545.0;

/** Ángulo en [0, 360). El % de JavaScript devuelve negativos para negativos. */
const normalizeDegrees = (degrees: number) => ((degrees % 360) + 360) % 360;

export function subsolarPoint(date: Date): LatLon {
  const daysSinceJ2000 = date.getTime() / MS_PER_DAY + UNIX_EPOCH_JULIAN_DAY - J2000_JULIAN_DAY;

  // Posición del sol sobre la eclíptica (su recorrido aparente a lo largo del año).
  const meanLongitude = normalizeDegrees(280.46 + 0.9856474 * daysSinceJ2000);
  const meanAnomaly = normalizeDegrees(357.528 + 0.9856003 * daysSinceJ2000) * DEG;
  const eclipticLongitude =
    (meanLongitude + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * DEG;
  const obliquity = (23.439 - 0.0000004 * daysSinceJ2000) * DEG; // inclinación del eje terrestre

  // Paso a coordenadas ecuatoriales: la declinación ES la latitud subsolar.
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude));

  // El tiempo sidéreo de Greenwich dice cuánto ha girado la Tierra: con él, la ascensión recta
  // se convierte en longitud geográfica.
  const greenwichSiderealTime = normalizeDegrees(280.46061837 + 360.98564736629 * daysSinceJ2000);
  const lon = normalizeDegrees(rightAscension / DEG - greenwichSiderealTime + 180) - 180;

  return { lat: declination / DEG, lon };
}
