import {
  NeutralToneMapping,
  NoColorSpace,
  type Object3D,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  type Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { subsolarPoint } from '../astro/sun';
import { type LatLon, latLonToVector3 } from '../geo/coordinates';
import { createAtmosphere } from '../globe/atmosphere';
import { createEarth } from '../globe/earth';
import { createMarker } from '../globe/marker';
import { createStars } from '../globe/stars';
import { attachGlobePicker, type PickHandlers } from './picking';

export interface GlobeScene {
  /** Marca el punto seleccionado en el globo, o quita la marca con null. */
  setMarker(point: LatLon | null): void;
  /** Añade o quita objetos de las capas de datos (columnas, cables). */
  add(object: Object3D): void;
  remove(object: Object3D): void;
  /** Coropleta de países sobre el planeta, o null para quitarla. */
  setCountryOverlay(texture: Texture | null): void;
  /** Para proyectar elementos a la pantalla (clic sobre una columna). */
  readonly camera: PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
}

/**
 * Monta la escena completa dentro de `container` y arranca el bucle de render.
 * Resuelve cuando las texturas han cargado y el bucle de render está en marcha.
 */
export async function createGlobeScene(container: HTMLElement, handlers: PickHandlers): Promise<GlobeScene> {
  const renderer = new WebGLRenderer({ antialias: true });
  // Más de 2 en pantallas retina cuesta mucho rendimiento y no se nota.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = SRGBColorSpace;
  // Tone mapping: comprime las luces fuertes (reflejo del sol, halo) en vez de quemarlas a blanco.
  // Neutral (Khronos) y no ACES: ACES oscurecía y desaturaba la foto de NASA.
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  // FOV estrecho (35°): menos deformación de perspectiva, aspecto de teleobjetivo.
  const camera = new PerspectiveCamera(35, container.clientWidth / container.clientHeight, 0.1, 200);
  camera.position.set(0, 0.8, 4.8).setLength(framingDistance(camera));

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; // inercia al soltar: el giro se frena poco a poco
  controls.dampingFactor = 0.05;
  controls.enablePan = false; // el globo siempre en el centro
  controls.minDistance = 1.35;
  controls.maxDistance = 9;
  controls.rotateSpeed = 0.45;
  controls.zoomSpeed = 0.6;
  // Giro lento mientras nadie toca: la escena no se ve congelada. Se para en la primera interacción.
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.25;
  controls.addEventListener('start', () => (controls.autoRotate = false));

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const [day, night, water] = await Promise.all([
    loadTexture('/textures/earth-day.jpg', true, maxAnisotropy),
    loadTexture('/textures/earth-night.jpg', true, maxAnisotropy),
    // La máscara de agua es un dato (0 tierra, 1 agua), no un color: sin conversión sRGB.
    loadTexture('/textures/earth-water.png', false, maxAnisotropy),
  ]);

  const earth = createEarth({ day, night, water });
  const atmosphere = createAtmosphere();
  const marker = createMarker();
  scene.add(createStars(), atmosphere.mesh, earth.mesh, marker.object);
  attachGlobePicker(renderer.domElement, camera, handlers);

  const sunDirection = new Vector3();
  const updateSun = () => {
    const { lat, lon } = subsolarPoint(new Date());
    latLonToVector3(lat, lon, 1, sunDirection);
    earth.setSunDirection(sunDirection);
    atmosphere.setSunDirection(sunDirection);
  };
  updateSun();
  // El sol se mueve 0,25° por minuto: recalcularlo cada fotograma sería trabajo tirado.
  window.setInterval(updateSun, 10_000);

  window.addEventListener('resize', () => {
    // Con 0 de ancho o alto (contenedor oculto o colapsado) el encuadre divide entre 0 y la cámara
    // acabaría en NaN para siempre. Se ignora: el siguiente resize con tamaño real lo arregla.
    if (container.clientWidth === 0 || container.clientHeight === 0) {
      return;
    }
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
    // Reencuadra solo si el usuario aún no ha tocado el globo: si ya hizo zoom, se respeta.
    if (controls.autoRotate) {
      camera.position.setLength(framingDistance(camera));
    }
  });

  renderer.setAnimationLoop((timeMs) => {
    controls.update(); // necesario cada fotograma por el damping y el autoRotate
    marker.update(timeMs / 1000);
    renderer.render(scene, camera);
  });

  return {
    setMarker: marker.setPosition,
    add: (object) => scene.add(object),
    remove: (object) => scene.remove(object),
    setCountryOverlay: earth.setOverlay,
    camera,
    canvas: renderer.domElement,
  };
}

/**
 * Distancia a la que el globo (con su halo y algo de aire) cabe entero en pantalla.
 * El FOV de la cámara es vertical: en una pantalla vertical (móvil) el que limita es el
 * horizontal, que es mucho más estrecho. Por eso se usa el menor de los dos.
 */
function framingDistance(camera: PerspectiveCamera): number {
  const halfVertical = (camera.fov * Math.PI) / 360;
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
  const visibleRadius = 1.3; // radio de la Tierra + halo + margen
  return visibleRadius / Math.sin(Math.min(halfVertical, halfHorizontal));
}

async function loadTexture(url: string, isColor: boolean, anisotropy: number): Promise<Texture> {
  const texture = await new TextureLoader().loadAsync(url);
  texture.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
  // Filtrado anisótropo: mantiene nítida la textura cerca del borde, donde se ve muy inclinada.
  texture.anisotropy = anisotropy;
  return texture;
}
