/**
 * Map-tab viewport maths for `GET /places/in-bounds` (BL1.6c): the visible
 * region as a bbox, clamped to what the API accepts, with a coarse key so
 * small pans reuse the same query.
 */

/** The API's widest rectangle per axis (`MAX_BBOX_SPAN_DEG`). */
export const MAX_BBOX_SPAN_DEG = 0.5
/** Treat anything wider than this as "zoomed out too far": rounding to 3 decimals can add 0.001 and the API rejects > 0.5. */
export const MAX_QUERY_SPAN_DEG = 0.49

export interface Bbox {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
}

/** Mapbox `[lng, lat]` corners (north-east, south-west) to a bbox, kept inside the world. */
export function bboxFromCorners(ne: readonly number[], sw: readonly number[]): Bbox {
  const lng = [ne[0], sw[0]].map((n) => Math.min(180, Math.max(-180, n)))
  const lat = [ne[1], sw[1]].map((n) => Math.min(90, Math.max(-90, n)))
  return {
    minLng: Math.min(...lng),
    maxLng: Math.max(...lng),
    minLat: Math.min(...lat),
    maxLat: Math.max(...lat),
  }
}

/** True when the view is wider than the API takes (the user zoomed out). */
export function isTooWide(b: Bbox): boolean {
  return b.maxLng - b.minLng > MAX_QUERY_SPAN_DEG || b.maxLat - b.minLat > MAX_QUERY_SPAN_DEG
}

/** ~100 m grid, so GPS-free panning of a few metres doesn't refetch. */
export function roundBbox(b: Bbox): Bbox {
  const r = (n: number) => Math.round(n * 1000) / 1000
  return { minLng: r(b.minLng), minLat: r(b.minLat), maxLng: r(b.maxLng), maxLat: r(b.maxLat) }
}

/** The `bbox` query value: `minLng,minLat,maxLng,maxLat`. */
export function bboxParam(b: Bbox): string {
  return `${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}`
}

/** True when the rectangle is valid for the API (min < max on both axes, span within the limit). */
export function isQueryable(b: Bbox): boolean {
  return b.minLng < b.maxLng && b.minLat < b.maxLat && b.maxLng - b.minLng <= MAX_BBOX_SPAN_DEG && b.maxLat - b.minLat <= MAX_BBOX_SPAN_DEG
}
