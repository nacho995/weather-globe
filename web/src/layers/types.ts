/** Contratos de /api/layers (paquete layers del backend). */

export type LayerKind = 'POINTS' | 'COUNTRIES' | 'LINES' | 'COMPANIES';

/** Entrada del catálogo GET /api/layers. */
export interface LayerSummary {
  id: string;
  kind: LayerKind;
  title: string;
  metric: string;
  attribution: string;
  note: string | null;
  loaded: boolean;
  items: number;
}

export interface LayerInfo {
  id: string;
  kind: LayerKind;
  attribution: string;
  note: string | null;
}

export interface GeoPointItem {
  id: string;
  name: string;
  countryCode: string;
  lat: number;
  lon: number;
  value: number;
}

export interface PointLayer {
  info: LayerInfo;
  points: GeoPointItem[];
}

export interface CountryValue {
  iso3: string;
  name: string;
  value: number;
  year: number;
}

export interface CountryLayer {
  info: LayerInfo;
  countries: CountryValue[];
}

export interface GeoLine {
  id: string;
  name: string;
  color: string;
  /** Tramos del trazado; cada tramo, una lista de pares [lon, lat]. */
  paths: number[][][];
}

export interface LineLayer {
  info: LayerInfo;
  lines: GeoLine[];
}

/** Empresa con métricas de contratación (CompanyLayer.java). Recuentos sobre ofertas de ingeniería. */
export interface HiringCompany {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  lat: number;
  lon: number;
  careersUrl: string;
  openRoles: number;
  engineeringRoles: number;
  juniorRoles: number;
  spainOrRemoteRoles: number;
  stackRoles: number;
  stack: { python: number; typescript: number; java: number; dotnet: number };
  /** 0-100: media de los percentiles de junior, España/remoto, stack y volumen de ingeniería. */
  accessibilityIndex: number;
}

export interface CompanyLayer {
  info: LayerInfo;
  companies: HiringCompany[];
}

// ---------- Validación de lo que llega por la red ----------
// Los tipos de TypeScript desaparecen al compilar: estas funciones comprueban en ejecución que
// la respuesta tiene la forma esperada antes de que el resto del código confíe en ella.

const KINDS: ReadonlySet<string> = new Set(['POINTS', 'COUNTRIES', 'LINES', 'COMPANIES']);

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => Number.isFinite(value);

function isLayerInfo(value: unknown): value is LayerInfo {
  return (
    isObject(value) &&
    isString(value.id) &&
    KINDS.has(value.kind as string) &&
    isString(value.attribution) &&
    (value.note === null || isString(value.note))
  );
}

const isLayerSummary = (entry: unknown): entry is LayerSummary =>
  isObject(entry) &&
  isLayerInfo(entry) &&
  isString(entry.title) &&
  isString(entry.metric) &&
  typeof entry.loaded === 'boolean' &&
  isNumber(entry.items);

/**
 * Entradas válidas del catálogo. Las que no se entienden (por ejemplo, un tipo de capa que el
 * backend añadió después de que este frontend se cacheara en el navegador) se ignoran en vez de
 * invalidar el catálogo entero: el resto de capas sigue funcionando.
 */
export function parseLayerCatalog(value: unknown): LayerSummary[] {
  if (!Array.isArray(value)) {
    throw new Error('Unexpected layer catalog');
  }
  return value.filter(isLayerSummary);
}

const isPoint = (value: unknown): boolean =>
  isObject(value) &&
  isString(value.id) &&
  isString(value.name) &&
  isString(value.countryCode) &&
  isNumber(value.lat) &&
  isNumber(value.lon) &&
  isNumber(value.value);

export function isPointLayer(value: unknown): value is PointLayer {
  return isObject(value) && isLayerInfo(value.info) && Array.isArray(value.points) && value.points.every(isPoint);
}

const isCountryValue = (value: unknown): boolean =>
  isObject(value) && isString(value.iso3) && isString(value.name) && isNumber(value.value) && isNumber(value.year);

export function isCountryLayer(value: unknown): value is CountryLayer {
  return (
    isObject(value) && isLayerInfo(value.info) && Array.isArray(value.countries) && value.countries.every(isCountryValue)
  );
}

const isPair = (value: unknown): boolean => Array.isArray(value) && value.length === 2 && value.every(isNumber);

const isLine = (value: unknown): boolean =>
  isObject(value) &&
  isString(value.id) &&
  isString(value.name) &&
  isString(value.color) &&
  Array.isArray(value.paths) &&
  value.paths.every((path) => Array.isArray(path) && path.every(isPair));

export function isLineLayer(value: unknown): value is LineLayer {
  return isObject(value) && isLayerInfo(value.info) && Array.isArray(value.lines) && value.lines.every(isLine);
}

const COMPANY_COUNTS = [
  'lat',
  'lon',
  'openRoles',
  'engineeringRoles',
  'juniorRoles',
  'spainOrRemoteRoles',
  'stackRoles',
  'accessibilityIndex',
] as const;

const isHiringCompany = (value: unknown): boolean =>
  isObject(value) &&
  isString(value.id) &&
  isString(value.name) &&
  isString(value.city) &&
  isString(value.countryCode) &&
  // El enlace acaba en un <a href>: solo https, nunca javascript: ni otros esquemas.
  isString(value.careersUrl) &&
  value.careersUrl.startsWith('https://') &&
  COMPANY_COUNTS.every((field) => isNumber(value[field])) &&
  isObject(value.stack) &&
  ['python', 'typescript', 'java', 'dotnet'].every((language) => isNumber((value.stack as Json)[language]));

export function isCompanyLayer(value: unknown): value is CompanyLayer {
  return (
    isObject(value) && isLayerInfo(value.info) && Array.isArray(value.companies) && value.companies.every(isHiringCompany)
  );
}
