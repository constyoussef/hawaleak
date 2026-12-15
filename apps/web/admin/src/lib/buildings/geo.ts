import type { Point } from "./point"

/** Beyond this many metres between a place's pin and its building's pin, staff get a hint. */
export const FAR_FROM_BUILDING_M = 30

/** Great-circle distance in metres (sphere, like the API's nearby search). */
export function distanceM(a: Point, b: Point): number {
  const R = 6371008.8
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Strictly more than 30 m apart. */
export const isFarFromBuilding = (metres: number) => metres > FAR_FROM_BUILDING_M

/** "12 m" / "1.3 km" as numbers for the caller to put in a message. */
export function formatDistance(metres: number): { unit: "m" | "km"; value: number } {
  return metres < 1000
    ? { unit: "m", value: Math.round(metres) }
    : { unit: "km", value: Math.round(metres / 100) / 10 }
}

/** Metres moved from the saved point; null when there is no saved point or no pin. */
export function movedMetres(saved: Point | null | undefined, now: Point | null | undefined): number | null {
  return saved && now ? distanceM(saved, now) : null
}
