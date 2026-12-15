import type { Point } from "../buildings/point"

/** Beyond this many metres from the saved point, the form asks before it can save. */
export const CONFIRM_MOVE_M = 200
/** Street-level zoom used when a point exists (doors are visible on satellite). */
export const POINT_ZOOM = 18
/** Used when there is no point and no area centre: an area-wide view. */
export const AREA_ZOOM = 14
/** The pilot area (Faqous), the last-resort centre. */
export const DEFAULT_CENTER: Point = { lat: 30.7283, lng: 31.797 }

/** A move longer than 200 m needs an explicit confirm before saving. */
export const needsMoveConfirm = (metres: number | null) => metres !== null && metres > CONFIRM_MOVE_M

/** Stable key of a point (5 decimals, about 1 m) for "confirmed at this point". */
export const pointKey = (p: Point | null) => (p ? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}` : "")

/** Where the map opens: the point at zoom 18, else the area centre, else the default. */
export function initialView(point: Point | null, areaCenter?: Point | null): { center: Point; zoom: number } {
  if (point) return { center: point, zoom: POINT_ZOOM }
  if (areaCenter) return { center: areaCenter, zoom: AREA_ZOOM }
  return { center: DEFAULT_CENTER, zoom: AREA_ZOOM }
}

/** [west, south, east, north] of the points, or null when there are none. */
export function boundsOf(points: Point[]): [number, number, number, number] | null {
  if (points.length === 0) return null
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)]
}

/** Coordinates as the API wants them: 6 decimals (about 0.1 m). */
export const roundCoord = (n: number) => Math.round(n * 1e6) / 1e6

/** A circle as a closed GeoJSON ring of `steps` points around `center`, `radiusM` away. */
export function circleRing(center: Point, radiusM: number, steps = 64): [number, number][] {
  const dLat = radiusM / 111320
  const dLng = radiusM / (111320 * Math.cos((center.lat * Math.PI) / 180))
  const ring: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI
    ring.push([center.lng + dLng * Math.cos(a), center.lat + dLat * Math.sin(a)])
  }
  return ring
}
