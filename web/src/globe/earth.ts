import {
  type Texture,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { EARTH_RADIUS } from '../geo/coordinates';
import vertexShader from './shaders/earth.vert.glsl?raw';
import fragmentShader from './shaders/earth.frag.glsl?raw';

export interface EarthTextures {
  day: Texture;
  night: Texture;
  water: Texture;
}

/**
 * La Tierra: una esfera con un shader propio que mezcla la textura de día y la de noche según
 * dónde está el sol. MeshStandardMaterial no sabe hacer esa mezcla, por eso ShaderMaterial.
 */
export function createEarth(textures: EarthTextures): { mesh: Mesh; setSunDirection(direction: Vector3): void } {
  // 128x64 segmentos: con menos, el borde del globo se ve poligonal al acercarse.
  const geometry = new SphereGeometry(EARTH_RADIUS, 128, 64);
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      dayMap: { value: textures.day },
      nightMap: { value: textures.night },
      waterMap: { value: textures.water },
      sunDirection: { value: new Vector3(1, 0, 0) },
    },
  });

  return {
    mesh: new Mesh(geometry, material),
    setSunDirection(direction: Vector3) {
      material.uniforms.sunDirection.value.copy(direction);
    },
  };
}
