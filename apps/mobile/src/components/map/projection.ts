export type Point = { lat: number; lng: number }
export type Box = { left: number; right: number; top: number; bottom: number }

/**
 * Fit a set of coordinates into a screen box (equirectangular — fine at
 * city scale). Returns a projector giving physical x (from the left) and y.
 * A single point, or points on one line, land in the middle of the box.
 */
export function projectToBox(points: Point[], box: Box) {
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const latSpan = maxLat - minLat
  const lngSpan = maxLng - minLng

  return ({ lat, lng }: Point) => ({
    x: lngSpan > 0 ? box.left + ((lng - minLng) / lngSpan) * (box.right - box.left) : (box.left + box.right) / 2,
    // North is up: larger latitude → smaller y.
    y: latSpan > 0 ? box.top + ((maxLat - lat) / latSpan) * (box.bottom - box.top) : (box.top + box.bottom) / 2,
  })
}
