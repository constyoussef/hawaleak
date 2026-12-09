import { haversineKm } from '../places/geo';

/** What area lookups need from an area. */
export interface AreaPoint {
  id: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The area whose circle contains the point. When circles overlap, the one
 * with the nearest centre wins (a point exactly between two goes to the
 * nearer centre; an exact tie goes to the first in the list).
 */
export function containingArea<T extends AreaPoint>(areas: T[], lat: number, lng: number): T | null {
  let best: { area: T; d: number } | null = null;
  for (const area of areas) {
    const d = haversineKm(area.lat, area.lng, lat, lng);
    if (d <= area.radiusKm && (!best || d < best.d)) best = { area, d };
  }
  return best?.area ?? null;
}

/** The area whose edge is nearest to the point, with that distance (km, 0.1). */
export function nearestArea<T extends AreaPoint>(areas: T[], lat: number, lng: number): { area: T; distanceKm: number } | null {
  let best: { area: T; distanceKm: number } | null = null;
  for (const area of areas) {
    const toEdge = Math.max(0, haversineKm(area.lat, area.lng, lat, lng) - area.radiusKm);
    if (!best || toEdge < best.distanceKm) best = { area, distanceKm: toEdge };
  }
  return best ? { area: best.area, distanceKm: round1(best.distanceKm) } : null;
}

/**
 * GET /areas/resolve: the containing area, else the nearest one with how
 * far its edge is, else nothing. Callers pass LIVE areas only.
 */
export function resolveArea<T extends AreaPoint>(
  areas: T[],
  lat: number,
  lng: number,
): { area: T | null; inside: boolean; distanceKm: number | null } {
  const inside = containingArea(areas, lat, lng);
  if (inside) return { area: inside, inside: true, distanceKm: 0 };
  const nearest = nearestArea(areas, lat, lng);
  return nearest ? { area: nearest.area, inside: false, distanceKm: nearest.distanceKm } : { area: null, inside: false, distanceKm: null };
}
