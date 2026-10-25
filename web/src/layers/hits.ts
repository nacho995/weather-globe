import type { LatLon } from '../geo/coordinates';
import { copyFor, type LayerCopy } from './copy';
import type { GeoPointItem, HiringCompany } from './types';

/** Ficha de un elemento de capa lista para el HUD: la usan el clic en el globo y el listado. */
export interface LayerHit {
  layerTitle: string;
  name: string;
  value: string;
  detail: string;
  attribution: string;
  /** Dónde poner el marcador: el elemento, no el punto exacto del clic. */
  point: LatLon;
  link?: { href: string; label: string };
}

const integer = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });

export function pointHit(item: GeoPointItem, copy: LayerCopy, attribution: string): LayerHit {
  return {
    layerTitle: copy.title,
    name: item.name,
    value: copy.format(item.value),
    detail: item.countryCode,
    attribution,
    point: { lat: item.lat, lon: item.lon },
  };
}

export function companyHit(company: HiringCompany, attribution: string): LayerHit {
  const { python, typescript, java, dotnet } = company.stack;
  const copy = copyFor('hiring-companies', '', '');
  return {
    layerTitle: copy.title,
    name: company.name,
    value: copy.format(company.accessibilityIndex),
    detail:
      `${integer.format(company.juniorRoles)} junior · ${integer.format(company.spainOrRemoteRoles)} en España o remoto · ` +
      `${integer.format(company.engineeringRoles)} de ingeniería · Python ${python} · TS/JS ${typescript} · ` +
      `Java ${java} · .NET ${dotnet}`,
    attribution,
    point: { lat: company.lat, lon: company.lon },
    link: { href: company.careersUrl, label: `Ver ofertas de ${company.name}` },
  };
}
