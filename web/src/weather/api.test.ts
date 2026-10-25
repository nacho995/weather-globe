import { afterEach, describe, expect, it, vi } from 'vitest';
import { type CurrentWeather, fetchCurrentWeather, isCurrentWeather, WeatherRequestError } from './api';
import { describeWeatherCode } from './wmo';

const MADRID: CurrentWeather = {
  lat: 40.4,
  lon: -3.7,
  temperatureC: 18.4,
  humidityPct: 50,
  windSpeedKmh: 12,
  windDirectionDeg: 45,
  weatherCode: 0,
  isDay: true,
  observedAt: '2026-10-25T12:00',
};

const respondWith = (response: Response | Error) =>
  vi.stubGlobal('fetch', vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response))));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function errorKindOf(promise: Promise<unknown>): Promise<string> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(WeatherRequestError);
  return (error as WeatherRequestError).kind;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchCurrentWeather', () => {
  it('requests the point with 4 decimals and returns the parsed weather', async () => {
    respondWith(json(MADRID));

    const weather = await fetchCurrentWeather({ lat: 40.416775, lon: -3.70379 }, new AbortController().signal);

    expect(weather).toEqual(MADRID);
    expect(fetch).toHaveBeenCalledWith('/api/weather/current?lat=40.4168&lon=-3.7038', expect.anything());
  });

  it.each([
    [400, 'invalid-location'],
    [429, 'rate-limited'],
    [502, 'unavailable'],
    [503, 'unavailable'],
  ])('maps HTTP %s to %s', async (status, kind) => {
    respondWith(json({ status }, status));

    expect(await errorKindOf(fetchCurrentWeather({ lat: 0, lon: 0 }, new AbortController().signal))).toBe(kind);
  });

  it('rejects a 200 whose body is not weather (a proxy error page, for example)', async () => {
    respondWith(new Response('<html>captive portal</html>', { status: 200 }));

    expect(await errorKindOf(fetchCurrentWeather({ lat: 0, lon: 0 }, new AbortController().signal))).toBe('unavailable');
  });

  it('reports a network failure as offline', async () => {
    respondWith(new TypeError('Failed to fetch'));

    expect(await errorKindOf(fetchCurrentWeather({ lat: 0, lon: 0 }, new AbortController().signal))).toBe('offline');
  });
});

describe('isCurrentWeather', () => {
  it('accepts a complete response', () => {
    expect(isCurrentWeather(MADRID)).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'weather'],
    ['a missing field', { ...MADRID, temperatureC: undefined }],
    ['a numeric string', { ...MADRID, temperatureC: '18' }],
    ['NaN', { ...MADRID, windSpeedKmh: Number.NaN }],
    ['a non-boolean isDay', { ...MADRID, isDay: 1 }],
  ])('rejects %s', (_label, value) => {
    expect(isCurrentWeather(value)).toBe(false);
  });
});

describe('describeWeatherCode', () => {
  it('translates known WMO codes and survives unknown ones', () => {
    expect(describeWeatherCode(0)).toBe('Despejado');
    expect(describeWeatherCode(95)).toBe('Tormenta');
    expect(describeWeatherCode(42)).toBe('Condición desconocida');
  });
});
