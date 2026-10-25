import { afterEach, describe, expect, it, vi } from 'vitest';
// ?raw (de Vite) importa el fichero como texto: sin depender de los tipos de Node en un proyecto de navegador.
import countriesJson from '../../public/data/countries.json?raw';
import { clearLayerCache, fetchLayer } from './client';
import { copyFor } from './copy';
import { type CountryShape, findCountry } from './countries';
import { boundingBox, containsPoint, densifyPath } from './geometry';
import { companyHit } from './hits';
import { sortHiring } from './rankingSheet';
import { logScale, percentileRanks, rampColor } from './scale';
import { type HiringCompany, isCompanyLayer, isCountryLayer, isLineLayer, isPointLayer, parseLayerCatalog } from './types';

describe('logScale', () => {
  it('maps 0 to 0 and the maximum to 1, compressing large values', () => {
    const scale = logScale([1, 100, 352_600]);
    expect(scale(0)).toBe(0);
    expect(scale(352_600)).toBe(1);
    expect(scale(100)).toBeGreaterThan(0.3); // en lineal sería 0,0003: invisible
  });

  it('copes with an empty or all-zero layer', () => {
    expect(logScale([])(5)).toBe(0);
    expect(logScale([0, 0])(0)).toBe(0);
  });

  it('handles 5000+ values without blowing the stack', () => {
    const values = Array.from({ length: 200_000 }, (_, i) => i);
    expect(logScale(values)(199_999)).toBe(1);
  });
});

describe('percentileRanks', () => {
  it('ranks from 0 to 1 regardless of outliers', () => {
    expect(percentileRanks([10, 1_000_000, 20])).toEqual([0, 1, 0.5]);
  });

  it('gives ties the same rank', () => {
    const ranks = percentileRanks([5, 5, 1, 9]);
    expect(ranks[0]).toBe(ranks[1]);
    expect(ranks[2]).toBe(0);
    expect(ranks[3]).toBe(1);
  });
});

describe('rampColor', () => {
  it('goes from dark blue to near white and clamps out-of-range input', () => {
    expect(rampColor(-1).getHexString()).toBe(rampColor(0).getHexString());
    expect(rampColor(2).getHexString()).toBe(rampColor(1).getHexString());
    expect(rampColor(1).r).toBeGreaterThan(rampColor(0).r);
  });
});

describe('densifyPath', () => {
  it('keeps every point on the sphere and steps at most the requested angle', () => {
    const points = densifyPath(
      [
        [-3.7, 40.4],
        [-74, 40.7],
      ],
      1.5,
      1,
    );
    for (const point of points) {
      expect(point.length()).toBeCloseTo(1.5, 9);
    }
    for (let i = 1; i < points.length; i++) {
      expect(points[i - 1].angleTo(points[i])).toBeLessThanOrEqual((1.0001 * Math.PI) / 180);
    }
  });

  it('crosses the antimeridian the short way', () => {
    const points = densifyPath(
      [
        [179, 0],
        [-179, 0],
      ],
      1,
      1,
    );
    expect(points).toHaveLength(3); // 2°: un solo punto intermedio, no la vuelta de 358°
  });
});

describe('containsPoint', () => {
  const square = [0, 0, 10, 0, 10, 10, 0, 10];
  const hole = [4, 4, 6, 4, 6, 6, 4, 6];

  it('detects points inside and outside a polygon', () => {
    expect(containsPoint([square], 5, 5)).toBe(true);
    expect(containsPoint([square], 15, 5)).toBe(false);
  });

  it('treats holes (lakes, enclaves) as outside', () => {
    expect(containsPoint([square, hole], 5, 5)).toBe(false);
    expect(containsPoint([square, hole], 2, 2)).toBe(true);
  });
});

describe('findCountry with the real Natural Earth data', () => {
  const raw = JSON.parse(countriesJson) as Array<{
    iso3: string;
    name: string;
    rings: number[][];
  }>;
  const countries: CountryShape[] = raw.map((c) => ({ ...c, box: boundingBox(c.rings) }));

  it.each([
    [-3.7, 40.4, 'ESP'],
    [2.35, 48.86, 'FRA'], // ISO_A3 de Francia es "-99" en Natural Earth: debe salir FRA igualmente
    [10.75, 59.91, 'NOR'], // ídem Noruega
    [103.82, 1.35, 'SGP'], // país pequeño: no existe en la versión 1:110m
    [139.69, 35.69, 'JPN'],
  ])('(%s, %s) is in %s', (lon, lat, iso3) => {
    expect(findCountry(countries, lon, lat)?.iso3).toBe(iso3);
  });

  it('returns null in the middle of the ocean', () => {
    expect(findCountry(countries, -40, 30)).toBeNull();
  });
});

describe('layer response guards', () => {
  const info = { id: 'x', kind: 'POINTS', attribution: 'a', note: null };

  it('accept well-formed layers', () => {
    expect(isPointLayer({ info, points: [{ id: '1', name: 'n', countryCode: 'ES', lat: 1, lon: 2, value: 3 }] })).toBe(true);
    expect(isCountryLayer({ info, countries: [{ iso3: 'ESP', name: 'Spain', value: 1.4, year: 2023 }] })).toBe(true);
    expect(
      isLineLayer({
        info,
        lines: [
          {
            id: 'c',
            name: 'c',
            color: '#ff0000',
            paths: [
              [
                [0, 0],
                [1, 1],
              ],
            ],
          },
        ],
      }),
    ).toBe(true);
    expect(parseLayerCatalog([{ ...info, title: 't', metric: 'm', loaded: true, items: 3 }])).toHaveLength(1);
  });

  it('skips catalog entries of unknown kinds instead of rejecting the whole catalog', () => {
    const known = { ...info, title: 't', metric: 'm', loaded: true, items: 3 };
    const future = { ...known, id: 'y', kind: 'VOXELS' };

    expect(parseLayerCatalog([known, future]).map((entry) => entry.id)).toEqual(['x']);
    expect(() => parseLayerCatalog({ not: 'an array' })).toThrow();
  });

  it('accepts companies only with an https careers link', () => {
    const company = {
      id: 'acme',
      name: 'Acme',
      city: 'Madrid',
      countryCode: 'ES',
      lat: 40.4,
      lon: -3.7,
      careersUrl: 'https://jobs.lever.co/acme',
      openRoles: 10,
      engineeringRoles: 5,
      juniorRoles: 1,
      spainOrRemoteRoles: 2,
      stackRoles: 3,
      stack: { python: 1, typescript: 2, java: 0, dotnet: 0 },
      accessibilityIndex: 61.5,
    };
    const layer = (c: unknown) => ({ info: { ...info, kind: 'COMPANIES' }, companies: [c] });

    expect(isCompanyLayer(layer(company))).toBe(true);
    expect(isCompanyLayer(layer({ ...company, careersUrl: 'javascript:alert(1)' }))).toBe(false);
    expect(isCompanyLayer(layer({ ...company, stack: { python: 1 } }))).toBe(false);
  });

  it('reject malformed ones', () => {
    expect(isPointLayer({ info, points: [{ id: '1', name: 'n', countryCode: 'ES', lat: '1', lon: 2, value: 3 }] })).toBe(false);
    expect(isPointLayer({ info: { ...info, kind: 'BOGUS' }, points: [] })).toBe(false);
    expect(isLineLayer({ info, lines: [{ id: 'c', name: 'c', color: '#f00', paths: [[[0]]] }] })).toBe(false);
  });
});

describe('fetchLayer', () => {
  afterEach(() => {
    clearLayerCache();
    vi.unstubAllGlobals();
  });

  const pointLayer = { info: { id: 'ai-research', kind: 'POINTS', attribution: 'a', note: null }, points: [] };

  it('shares one download between simultaneous requests for the same layer', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(pointLayer))));
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([fetchLayer('ai-research', isPointLayer), fetchLayer('ai-research', isPointLayer)]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(pointLayer)));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLayer('ai-research', isPointLayer)).rejects.toThrow('503');
    await expect(fetchLayer('ai-research', isPointLayer)).resolves.toEqual(pointLayer);
  });

  it('refuses ids that are not plain slugs', async () => {
    await expect(fetchLayer('../actuator', isPointLayer)).rejects.toThrow('Invalid layer id');
  });
});

describe('copyFor', () => {
  it('formats values in Spanish and falls back for unknown layers', () => {
    expect(copyFor('software-companies', '', '').format(352_600)).toBe('352.600 empleados');
    expect(copyFor('hightech-exports', '', '').format(857_000_000_000)).toBe('857,0 mil millones US$');
    expect(copyFor('new-layer', 'New layer', 'Things').title).toBe('New layer');
  });
});

const hiring = (overrides: Partial<HiringCompany>): HiringCompany => ({
  id: 'acme',
  name: 'Acme',
  city: 'Madrid',
  countryCode: 'ES',
  lat: 40.4,
  lon: -3.7,
  careersUrl: 'https://jobs.lever.co/acme',
  openRoles: 10,
  engineeringRoles: 5,
  juniorRoles: 1,
  spainOrRemoteRoles: 2,
  stackRoles: 3,
  stack: { python: 1, typescript: 2, java: 0, dotnet: 0 },
  accessibilityIndex: 50,
  ...overrides,
});

describe('sortHiring', () => {
  const alpha = hiring({ id: 'a', name: 'Alpha', accessibilityIndex: 40, juniorRoles: 9 });
  const beta = hiring({ id: 'b', name: 'Beta', accessibilityIndex: 80, juniorRoles: 2 });
  const gamma = hiring({ id: 'c', name: 'Gamma', accessibilityIndex: 80, juniorRoles: 2 });

  it('orders by the chosen criterion, highest first, without touching the input', () => {
    const input = [alpha, beta, gamma];

    expect(sortHiring(input, 'index').map((c) => c.name)).toEqual(['Beta', 'Gamma', 'Alpha']);
    expect(sortHiring(input, 'junior').map((c) => c.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(input.map((c) => c.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  it('breaks ties by index and then by name, so the order is stable', () => {
    const tied = hiring({ id: 'd', name: 'Delta', accessibilityIndex: 90, juniorRoles: 2 });

    expect(sortHiring([gamma, beta, tied], 'junior').map((c) => c.name)).toEqual(['Delta', 'Beta', 'Gamma']);
  });
});

describe('companyHit', () => {
  it('builds the HUD card with the careers link', () => {
    const hit = companyHit(hiring({ accessibilityIndex: 61.54, juniorRoles: 12_000 }), 'Lever');

    expect(hit.layerTitle).toBe('Contratando ahora');
    expect(hit.value).toBe('Índice 61,5 de 100');
    expect(hit.detail).toContain('12.000 junior');
    expect(hit.point).toEqual({ lat: 40.4, lon: -3.7 });
    expect(hit.link).toEqual({ href: 'https://jobs.lever.co/acme', label: 'Ver ofertas de Acme' });
  });
});
