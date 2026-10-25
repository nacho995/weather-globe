import type { LatLon } from '../geo/coordinates';

/** Respuesta de GET /api/weather/current (CurrentWeather.java en el backend). */
export interface CurrentWeather {
  lat: number;
  lon: number;
  temperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  weatherCode: number;
  isDay: boolean;
  /** Hora de la medición en UTC, sin zona: "2026-10-25T03:30". */
  observedAt: string;
}

export type WeatherErrorKind = 'invalid-location' | 'rate-limited' | 'unavailable' | 'timeout' | 'offline';

/** Error ya traducido a un mensaje que se puede enseñar tal cual al usuario. */
export class WeatherRequestError extends Error {
  readonly kind: WeatherErrorKind;

  constructor(kind: WeatherErrorKind, message: string) {
    super(message);
    this.name = 'WeatherRequestError';
    this.kind = kind;
  }
}

const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Pide al backend el tiempo actual de un punto.
 *
 * @param signal se aborta cuando el usuario hace otro clic. En ese caso el error que salga no
 *               importa: quien llama comprueba `signal.aborted` y lo ignora.
 * @throws WeatherRequestError con el motivo ya convertido en mensaje
 */
export async function fetchCurrentWeather({ lat, lon }: LatLon, signal: AbortSignal): Promise<CurrentWeather> {
  const url = `/api/weather/current?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      // Se cancela por lo que ocurra antes: un clic nuevo o que pasen 10 s sin respuesta.
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new WeatherRequestError('timeout', 'El servicio meteorológico tarda demasiado en responder.');
    }
    throw new WeatherRequestError('offline', 'Sin conexión con el servidor.');
  }

  if (!response.ok) {
    throw errorForStatus(response.status);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!isCurrentWeather(body)) {
    throw new WeatherRequestError('unavailable', 'El servidor ha devuelto una respuesta inesperada.');
  }
  return body;
}

function errorForStatus(status: number): WeatherRequestError {
  if (status === 400) {
    return new WeatherRequestError('invalid-location', 'Coordenadas no válidas.');
  }
  if (status === 429) {
    return new WeatherRequestError('rate-limited', 'Demasiadas consultas seguidas. Espera unos segundos.');
  }
  return new WeatherRequestError('unavailable', 'El servicio meteorológico no responde. Inténtalo en un momento.');
}

const NUMERIC_FIELDS = [
  'lat',
  'lon',
  'temperatureC',
  'humidityPct',
  'windSpeedKmh',
  'windDirectionDeg',
  'weatherCode',
] as const;

/**
 * Comprueba la forma de la respuesta antes de usarla. Los tipos de TypeScript desaparecen al
 * compilar: lo que llega por la red puede ser cualquier cosa (un proxy, una página de error...).
 */
export function isCurrentWeather(value: unknown): value is CurrentWeather {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    NUMERIC_FIELDS.every((field) => Number.isFinite(record[field])) &&
    typeof record.isDay === 'boolean' &&
    typeof record.observedAt === 'string'
  );
}
