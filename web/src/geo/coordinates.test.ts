import { SphereGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { latLonToVector3, vector3ToLatLon } from './coordinates';

const expectClose = (actual: Vector3, expected: Vector3) => {
  expect(actual.distanceTo(expected)).toBeLessThan(1e-9);
};

describe('latLonToVector3', () => {
  it('places Greenwich on +X, the Americas (-90°) on +Z and the North Pole on +Y', () => {
    expectClose(latLonToVector3(0, 0), new Vector3(1, 0, 0));
    expectClose(latLonToVector3(0, -90), new Vector3(0, 0, 1));
    expectClose(latLonToVector3(90, 37), new Vector3(0, 1, 0));
  });

  it('scales with the radius and reuses the target vector', () => {
    const target = new Vector3();
    const result = latLonToVector3(0, 0, 2, target);
    expect(result).toBe(target);
    expectClose(result, new Vector3(2, 0, 0));
  });

  // El invariante que importa: el mismo lat/lon debe caer en el mismo punto que la textura
  // equirectangular sobre SphereGeometry. Si no, todo marcador saldría desplazado del mapa.
  it('matches the texture mapping of SphereGeometry at every vertex', () => {
    const sphere = new SphereGeometry(1, 64, 32);
    const position = sphere.getAttribute('position');
    const uv = sphere.getAttribute('uv');
    const vertex = new Vector3();
    for (let i = 0; i < position.count; i++) {
      const lon = uv.getX(i) * 360 - 180;
      const lat = (uv.getY(i) - 0.5) * 180;
      vertex.fromBufferAttribute(position, i);
      expect(latLonToVector3(lat, lon).distanceTo(vertex)).toBeLessThan(1e-6);
    }
  });
});

describe('vector3ToLatLon', () => {
  it('is the exact inverse of latLonToVector3', () => {
    for (let lat = -80; lat <= 80; lat += 20) {
      for (let lon = -180; lon < 180; lon += 40) {
        const back = vector3ToLatLon(latLonToVector3(lat, lon, 1.7));
        expect(back.lat).toBeCloseTo(lat, 9);
        expect(back.lon).toBeCloseTo(lon, 9);
      }
    }
  });

  it('never returns NaN at the poles, even with rounding error', () => {
    expect(vector3ToLatLon(new Vector3(0, 1.0000000002, 0)).lat).toBe(90);
    expect(vector3ToLatLon(new Vector3(0, -1, 0)).lat).toBe(-90);
  });

  it('returns longitudes in [-180, 180)', () => {
    expect(vector3ToLatLon(latLonToVector3(0, 180)).lon).toBeCloseTo(-180, 9);
  });
});
