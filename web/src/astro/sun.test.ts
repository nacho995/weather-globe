import { describe, expect, it } from 'vitest';
import { subsolarPoint } from './sun';

describe('subsolarPoint', () => {
  it('reaches the Tropic of Cancer at the June solstice', () => {
    const { lat } = subsolarPoint(new Date('2026-06-21T12:00:00Z'));
    expect(lat).toBeCloseTo(23.44, 1);
  });

  it('reaches the Tropic of Capricorn at the December solstice', () => {
    const { lat } = subsolarPoint(new Date('2026-12-21T12:00:00Z'));
    expect(lat).toBeCloseTo(-23.44, 1);
  });

  it('crosses the equator at the real 2026 March equinox (20 Mar, 14:46 UTC)', () => {
    const { lat } = subsolarPoint(new Date('2026-03-20T14:46:00Z'));
    expect(Math.abs(lat)).toBeLessThan(0.05);
  });

  it('follows the equation of time: on 3 Nov the sun runs ~16 min early, so noon UTC is at ~4° W', () => {
    const { lon } = subsolarPoint(new Date('2026-11-03T12:00:00Z'));
    expect(lon).toBeCloseTo(-4.1, 0);
  });

  it('always returns longitudes in [-180, 180)', () => {
    for (let hour = 0; hour < 24 * 365; hour += 37) {
      const { lon } = subsolarPoint(new Date(Date.UTC(2026, 0, 1) + hour * 3_600_000));
      expect(lon).toBeGreaterThanOrEqual(-180);
      expect(lon).toBeLessThan(180);
    }
  });
});
