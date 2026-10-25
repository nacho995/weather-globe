import { isLayerCatalog, type LayerSummary } from './types';

const SAFE_ID = /^[a-z0-9-]+$/;

/** Una promesa por capa: dos peticiones simultáneas a la misma capa comparten una sola descarga. */
const layerRequests = new Map<string, Promise<unknown>>();

export async function fetchCatalog(): Promise<LayerSummary[]> {
  const body = await getJson('/api/layers');
  if (!isLayerCatalog(body)) {
    throw new Error('Unexpected layer catalog');
  }
  return body;
}

/**
 * Descarga una capa una sola vez y la valida con `guard`. Si falla, se olvida la promesa para
 * que el siguiente intento vuelva a pedirla: un error no se queda cacheado para siempre.
 */
export function fetchLayer<T>(id: string, guard: (value: unknown) => value is T): Promise<T> {
  // El id viene del catálogo del servidor y acaba en la URL: solo se aceptan slugs normales.
  if (!SAFE_ID.test(id)) {
    return Promise.reject(new Error(`Invalid layer id: ${id}`));
  }
  let request = layerRequests.get(id);
  if (!request) {
    request = getJson(`/api/layers/${id}`).then((body) => {
      if (!guard(body)) {
        throw new Error(`Unexpected shape for layer ${id}`);
      }
      return body;
    });
    request.catch(() => layerRequests.delete(id));
    layerRequests.set(id, request);
  }
  return request as Promise<T>;
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}`);
  }
  return response.json();
}

/** Solo para tests: vacía la memoria de peticiones entre casos. */
export function clearLayerCache(): void {
  layerRequests.clear();
}
