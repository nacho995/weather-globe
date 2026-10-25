import { AdditiveBlending, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { latLonToVector3, type LatLon } from '../geo/coordinates';

const MARKER_COLOR = new Color('#5fd4ff');
const PULSE_SECONDS = 1.8;
// Un pelo por encima de la superficie: a la misma altura que la Tierra, la GPU no sabría qué
// dibujar delante y el anillo parpadearía (z-fighting).
const SURFACE_OFFSET = 1.002;

export interface Marker {
  object: Group;
  /** Coloca el marcador en un punto, o lo oculta con null. */
  setPosition(point: LatLon | null): void;
  /** Avanza la animación del pulso; se llama en cada fotograma. */
  update(seconds: number): void;
}

/** Anillo fijo sobre el punto elegido y un segundo anillo que se expande y se desvanece. */
export function createMarker(): Marker {
  const ringMaterial = (opacity: number) =>
    new MeshBasicMaterial({
      color: MARKER_COLOR,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
  const core = new Mesh(new RingGeometry(0.011, 0.015, 48), ringMaterial(0.95));
  const pulseMaterial = ringMaterial(0.7);
  const pulse = new Mesh(new RingGeometry(0.015, 0.018, 48), pulseMaterial);

  const group = new Group();
  group.add(core, pulse);
  group.visible = false;
  const outward = new Vector3();

  return {
    object: group,
    setPosition(point) {
      group.visible = point !== null;
      if (point === null) {
        return;
      }
      latLonToVector3(point.lat, point.lon, SURFACE_OFFSET, group.position);
      // RingGeometry está en el plano XY mirando a +Z, y lookAt apunta ese +Z al objetivo:
      // apuntar al doble de la posición deja el anillo tumbado sobre la superficie.
      group.lookAt(outward.copy(group.position).multiplyScalar(2));
    },
    update(seconds) {
      const phase = (seconds % PULSE_SECONDS) / PULSE_SECONDS; // de 0 a 1 en cada pulso
      pulse.scale.setScalar(1 + phase * 2.2);
      pulseMaterial.opacity = 0.7 * (1 - phase) ** 2;
    },
  };
}
