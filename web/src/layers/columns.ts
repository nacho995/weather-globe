import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  type PerspectiveCamera,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { latLonToVector3 } from '../geo/coordinates';
import { logScale, rampColor } from './scale';
import type { GeoPointItem } from './types';

const BASE_RADIUS = 1.0005;
const COLUMN_RADIUS = 0.0028;
const MIN_HEIGHT = 0.006;
// Capas densas (miles de puntos, como los centros de datos) con columnas más cortas: altas,
// en el borde del globo parecen un puercoespín y tapan lo que hay detrás.
const MAX_EXTRA_HEIGHT = 0.14;
const DENSE_LAYER_ITEMS = 1000;
const DENSE_MAX_EXTRA_HEIGHT = 0.06;
/** Distancia máxima en píxeles entre el clic y una columna para considerarla pulsada. */
const HIT_TOLERANCE_PX = 10;

export interface ColumnsView {
  object: InstancedMesh;
  /** Elemento cuya columna está bajo esas coordenadas de pantalla, o null. */
  itemAt(clientX: number, clientY: number, camera: PerspectiveCamera, canvas: HTMLCanvasElement): GeoPointItem | null;
  /** Valores mínimo y máximo, para la leyenda. */
  range: { min: number; max: number };
}

/**
 * Una columna de luz por elemento, todas en un único InstancedMesh: una sola geometría y una
 * sola llamada de dibujo para miles de columnas. Cada instancia solo aporta su matriz
 * (posición, orientación, tamaño) y su color.
 */
export function createColumns(items: readonly GeoPointItem[]): ColumnsView {
  // Cilindro hexagonal abierto con la base en y=0: escalarlo en Y lo alarga hacia arriba.
  const geometry = new CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
  const material = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.9,
    blending: AdditiveBlending, // donde se acumulan muchas (Europa, EE. UU.) la luz se suma y brilla más
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new InstancedMesh(geometry, material, items.length);

  const values = items.map((item) => item.value);
  const scale = logScale(values);
  const maxExtraHeight = items.length > DENSE_LAYER_ITEMS ? DENSE_MAX_EXTRA_HEIGHT : MAX_EXTRA_HEIGHT;
  // Base y cima de cada columna en un Float32Array: 6 floats por elemento, para el clic.
  const ends = new Float32Array(items.length * 6);

  const up = new Vector3(0, 1, 0);
  const position = new Vector3();
  const direction = new Vector3();
  const orientation = new Quaternion();
  const size = new Vector3();
  const matrix = new Matrix4();
  const color = new Color();

  items.forEach((item, i) => {
    const t = scale(item.value);
    const height = MIN_HEIGHT + maxExtraHeight * t;
    latLonToVector3(item.lat, item.lon, BASE_RADIUS, position);
    direction.copy(position).normalize();
    // Gira el eje Y del cilindro hasta la vertical del lugar (la normal de la esfera).
    orientation.setFromUnitVectors(up, direction);
    size.set(COLUMN_RADIUS, height, COLUMN_RADIUS);
    mesh.setMatrixAt(i, matrix.compose(position, orientation, size));
    // Hasta 0,8 de la rampa, sin llegar al blanco: con mezcla aditiva el blanco quema y se pierde el tono.
    mesh.setColorAt(i, rampColor(0.3 + 0.5 * t, color));

    ends.set([position.x, position.y, position.z], i * 6);
    ends.set(position.addScaledVector(direction, height).toArray(), i * 6 + 3);
  });

  const base = new Vector3();
  const top = new Vector3();
  const screenBase = new Vector2();
  const screenTop = new Vector2();
  const click = new Vector2();

  return {
    object: mesh,
    range: {
      min: values.reduce((a, b) => Math.min(a, b), Infinity),
      max: values.reduce((a, b) => Math.max(a, b), -Infinity),
    },
    itemAt(clientX, clientY, camera, canvas) {
      // Recorrido lineal: con ~5.000 elementos son microsegundos por clic. Con cientos de miles
      // haría falta un índice espacial (rejilla o árbol) para no proyectarlos todos.
      const rect = canvas.getBoundingClientRect();
      click.set(clientX - rect.left, clientY - rect.top);
      let best: GeoPointItem | null = null;
      let bestDistance = HIT_TOLERANCE_PX;
      for (let i = 0; i < items.length; i++) {
        base.fromArray(ends, i * 6);
        // Un punto de la superficie solo se ve si la cámara está en su hemisferio (dot > radio²).
        if (base.dot(camera.position) <= BASE_RADIUS * BASE_RADIUS) {
          continue;
        }
        top.fromArray(ends, i * 6 + 3);
        toScreen(base, camera, rect, screenBase);
        toScreen(top, camera, rect, screenTop);
        const distance = distanceToSegment(click, screenBase, screenTop);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = items[i];
        }
      }
      return best;
    },
  };
}

function toScreen(point: Vector3, camera: PerspectiveCamera, rect: DOMRect, target: Vector2): Vector2 {
  const ndc = point.clone().project(camera);
  return target.set(((ndc.x + 1) / 2) * rect.width, ((1 - ndc.y) / 2) * rect.height);
}

/** Distancia de un punto a un segmento: la columna se puede pulsar en cualquier punto de su altura. */
function distanceToSegment(point: Vector2, a: Vector2, b: Vector2): number {
  const lengthSquared = a.distanceToSquared(b);
  if (lengthSquared === 0) {
    return point.distanceTo(a);
  }
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / lengthSquared));
  return Math.hypot(point.x - (a.x + t * (b.x - a.x)), point.y - (a.y + t * (b.y - a.y)));
}
