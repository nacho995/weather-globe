/**
 * Códigos WMO 4677 (simplificados) que Open-Meteo devuelve en "weather_code".
 * ReadonlyMap: tabla fija de consulta en O(1) que nadie debe poder modificar en ejecución.
 */
const DESCRIPTIONS: ReadonlyMap<number, string> = new Map([
  [0, 'Despejado'],
  [1, 'Mayormente despejado'],
  [2, 'Parcialmente nuboso'],
  [3, 'Cubierto'],
  [45, 'Niebla'],
  [48, 'Niebla con escarcha'],
  [51, 'Llovizna débil'],
  [53, 'Llovizna'],
  [55, 'Llovizna intensa'],
  [56, 'Llovizna helada'],
  [57, 'Llovizna helada intensa'],
  [61, 'Lluvia débil'],
  [63, 'Lluvia'],
  [65, 'Lluvia intensa'],
  [66, 'Lluvia helada'],
  [67, 'Lluvia helada intensa'],
  [71, 'Nieve débil'],
  [73, 'Nieve'],
  [75, 'Nieve intensa'],
  [77, 'Granos de nieve'],
  [80, 'Chubascos débiles'],
  [81, 'Chubascos'],
  [82, 'Chubascos violentos'],
  [85, 'Chubascos de nieve'],
  [86, 'Chubascos de nieve intensos'],
  [95, 'Tormenta'],
  [96, 'Tormenta con granizo'],
  [99, 'Tormenta con granizo fuerte'],
]);

export function describeWeatherCode(code: number): string {
  return DESCRIPTIONS.get(code) ?? 'Condición desconocida';
}
