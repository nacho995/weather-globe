import { describe, expect, it } from 'vitest';
import { compassPoint, formatLatLon } from './format';

describe('formatLatLon', () => {
  it('uses hemisphere letters instead of signs', () => {
    expect(formatLatLon({ lat: 40.4168, lon: -3.7038 })).toBe('40.42° N  3.70° O');
    expect(formatLatLon({ lat: -33.8688, lon: 151.2093 })).toBe('33.87° S  151.21° E');
  });
});

describe('compassPoint', () => {
  it.each([
    [0, 'N'],
    [22, 'N'],
    [23, 'NE'],
    [90, 'E'],
    [200, 'S'],
    [337.6, 'N'],
    [-45, 'NO'],
    [720, 'N'],
  ])('%s° is %s', (degrees, expected) => {
    expect(compassPoint(degrees)).toBe(expected);
  });
});
