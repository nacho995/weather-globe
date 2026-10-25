import { AdditiveBlending, BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { EARTH_RADIUS } from '../geo/coordinates';
import vertexShader from './shaders/atmosphere.vert.glsl?raw';
import fragmentShader from './shaders/atmosphere.frag.glsl?raw';

/** Grosor del halo: 6 % del radio. Más grueso parece una burbuja; más fino, una línea. */
const ATMOSPHERE_SCALE = 1.06;

/** Halo atmosférico alrededor del globo. */
export function createAtmosphere(): { mesh: Mesh; setSunDirection(direction: Vector3): void } {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      sunDirection: { value: new Vector3(1, 0, 0) },
      glowColor: { value: new Color(0.45, 0.68, 1.0) },
      // Geometría: la mirada tangente a la Tierra (radio 1) corta la cáscara (radio 1.06) con este coseno.
      limbCos: { value: Math.sqrt(1 - 1 / ATMOSPHERE_SCALE ** 2) },
    },
    side: BackSide, // la cara interior: así el halo queda detrás del globo y no lo tapa
    blending: AdditiveBlending, // suma luz al fondo en vez de pintar encima
    transparent: true,
    depthWrite: false,
  });

  return {
    mesh: new Mesh(new SphereGeometry(EARTH_RADIUS * ATMOSPHERE_SCALE, 96, 48), material),
    setSunDirection(direction: Vector3) {
      material.uniforms.sunDirection.value.copy(direction);
    },
  };
}
