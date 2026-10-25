import { type BoundingBox, boundingBox, containsPoint } from './geometry';

/** Contorno de un país (Natural Earth 1:50m, dominio público). */
export interface CountryShape {
  iso3: string;
  name: string;
  /** Anillos planos [lon, lat, lon, lat, ...]: polígonos exteriores y huecos mezclados. */
  rings: number[][];
  box: BoundingBox;
}

let shapes: Promise<CountryShape[]> | null = null;

/** Descarga los contornos una sola vez (≈420 KB comprimidos) y solo cuando se activa una capa de países. */
export function loadCountryShapes(): Promise<CountryShape[]> {
  shapes ??= fetch('/data/countries.json')
    .then((response) => {
      if (!response.ok) {
        throw new Error(`countries.json answered HTTP ${response.status}`);
      }
      return response.json() as Promise<unknown>;
    })
    .then((body) => {
      if (!Array.isArray(body)) {
        throw new Error('Unexpected countries.json');
      }
      return body.map(toShape);
    })
    .catch((error: unknown) => {
      shapes = null; // permite reintentar
      throw error;
    });
  return shapes;
}

function toShape(entry: unknown): CountryShape {
  const { iso3, name, rings } = entry as { iso3: unknown; name: unknown; rings: unknown };
  if (typeof iso3 !== 'string' || typeof name !== 'string' || !Array.isArray(rings)) {
    throw new Error('Unexpected country entry');
  }
  return { iso3, name, rings, box: boundingBox(rings) };
}

/**
 * País que contiene el punto, o null (océano). Primero se descarta por caja envolvente, que es
 * una comparación barata; el test de polígono, que recorre miles de vértices, solo se hace con
 * los pocos países cuya caja contiene el punto.
 */
export function findCountry(countries: readonly CountryShape[], lon: number, lat: number): CountryShape | null {
  for (const country of countries) {
    const { box } = country;
    if (lon < box.minLon || lon > box.maxLon || lat < box.minLat || lat > box.maxLat) {
      continue;
    }
    if (containsPoint(country.rings, lon, lat)) {
      return country;
    }
  }
  return null;
}
