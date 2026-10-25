import {
  DataTexture,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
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

export interface Earth {
  mesh: Mesh;
  setSunDirection(direction: Vector3): void;
  /** Textura de países encima del planeta, o null para quitarla. */
  setOverlay(texture: Texture | null): void;
}

/**
 * La Tierra: una esfera con un shader propio que mezcla la textura de día y la de noche según
 * dónde está el sol. MeshStandardMaterial no sabe hacer esa mezcla, por eso ShaderMaterial.
 */
export function createEarth(textures: EarthTextures): Earth {
  // Un píxel transparente: el shader siempre tiene una textura que leer aunque no haya capa.
  const noOverlay = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  noOverlay.needsUpdate = true;

  // 128x64 segmentos: con menos, el borde del globo se ve poligonal al acercarse.
  const geometry = new SphereGeometry(EARTH_RADIUS, 128, 64);
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      dayMap: { value: textures.day },
      nightMap: { value: textures.night },
      waterMap: { value: textures.water },
      overlayMap: { value: noOverlay },
      overlayStrength: { value: 0 },
      sunDirection: { value: new Vector3(1, 0, 0) },
    },
  });

  return {
    mesh: new Mesh(geometry, material),
    setSunDirection(direction) {
      material.uniforms.sunDirection.value.copy(direction);
    },
    setOverlay(texture) {
      material.uniforms.overlayMap.value = texture ?? noOverlay;
      material.uniforms.overlayStrength.value = texture ? 1 : 0;
    },
  };
}
