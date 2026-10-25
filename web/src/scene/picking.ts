import { type PerspectiveCamera, Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { EARTH_RADIUS, type LatLon, vector3ToLatLon } from '../geo/coordinates';

/** Si el puntero se mueve más que esto entre bajar y subir, era un arrastre para girar, no un clic. */
const CLICK_MAX_MOVEMENT_PX = 5;

/** Posición del puntero en la ventana, en píxeles CSS. */
export interface ScreenPoint {
  clientX: number;
  clientY: number;
}

export interface PickHandlers {
  /** Clic (o toque) sobre el globo: el punto geográfico y dónde se pulsó en pantalla. */
  onPick(point: LatLon, screen: ScreenPoint): void;
  /** El ratón pasa por encima: el punto bajo el cursor, o null si está fuera del globo. */
  onHover(point: LatLon | null): void;
}

/**
 * Convierte posiciones del puntero en latitud/longitud sobre el globo.
 *
 * Se intersecta el rayo con una esfera matemática, no con la malla: es exacto (la malla es un
 * poliedro de ~16.000 triángulos que solo aproxima la esfera) y cuesta una sola operación en vez
 * de probar triángulo a triángulo.
 */
export function attachGlobePicker(canvas: HTMLCanvasElement, camera: PerspectiveCamera, handlers: PickHandlers): void {
  const raycaster = new Raycaster();
  const globe = new Sphere(new Vector3(), EARTH_RADIUS);
  const pointer = new Vector2();
  const hit = new Vector3();

  const pickAt = (clientX: number, clientY: number): LatLon | null => {
    const rect = canvas.getBoundingClientRect();
    // Coordenadas normalizadas de dispositivo: de -1 a 1 en ambos ejes, con la Y hacia arriba.
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray.intersectSphere(globe, hit) ? vector3ToLatLon(hit) : null;
  };

  let pressedAt: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    pressedAt = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointerup', (event) => {
    const isClick =
      pressedAt !== null && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) <= CLICK_MAX_MOVEMENT_PX;
    pressedAt = null;
    const point = isClick ? pickAt(event.clientX, event.clientY) : null;
    if (point) {
      handlers.onPick(point, { clientX: event.clientX, clientY: event.clientY });
    }
  });

  // pointermove puede llegar cientos de veces por segundo: se calcula como mucho una vez por
  // fotograma, con la última posición conocida.
  let lastMove: PointerEvent | null = null;
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') {
      return; // en pantallas táctiles no hay cursor que seguir
    }
    if (lastMove === null) {
      requestAnimationFrame(() => {
        if (lastMove) {
          handlers.onHover(pickAt(lastMove.clientX, lastMove.clientY));
          lastMove = null;
        }
      });
    }
    lastMove = event;
  });
  canvas.addEventListener('pointerleave', () => {
    lastMove = null; // descarta un cálculo pendiente que llegaría después de salir
    handlers.onHover(null);
  });
}
