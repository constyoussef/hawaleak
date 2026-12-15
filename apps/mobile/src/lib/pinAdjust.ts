import type { FieldPlaceInput } from '@hawaleak/types'

/** The collector may nudge the pin; further than this it is no longer the GPS fix. */
export const PIN_MOVED_M = 5
/** The API takes 0-5000 whole metres. */
const ACCURACY_MAX_M = 5000

export interface Point {
  lat: number
  lng: number
}

/** Straight-line metres between two points (haversine). */
export function distanceM(a: Point, b: Point): number {
  const R = 6371008.8
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

interface PinDraft {
  lat?: number
  lng?: number
  /** Accuracy of the GPS fix, metres. */
  accuracyM?: number
  /** Where the GPS fix was; missing on drafts from before the adjust step (then the pin is the fix). */
  fixLat?: number
  fixLng?: number
}

/** True when the pin was panned more than PIN_MOVED_M from the GPS fix. */
export function pinAdjusted(draft: PinDraft): boolean {
  if (draft.lat === undefined || draft.lng === undefined) return false
  const fix = { lat: draft.fixLat ?? draft.lat, lng: draft.fixLng ?? draft.lng }
  return distanceM(fix, { lat: draft.lat, lng: draft.lng }) > PIN_MOVED_M
}

/**
 * The point part of the field-tool payload. `accuracyM` (a whole number)
 * goes only with an untouched GPS fix: the server records FIELD_GPS from it.
 * A pin the collector moved by hand is sent without it (ADMIN_PIN), and a
 * place with no fresh fix (edit without "update location") has none.
 */
export function pinFields(draft: PinDraft): Pick<FieldPlaceInput, 'lat' | 'lng' | 'accuracyM'> | null {
  if (draft.lat === undefined || draft.lng === undefined) return null
  const out: Pick<FieldPlaceInput, 'lat' | 'lng' | 'accuracyM'> = { lat: draft.lat, lng: draft.lng }
  if (draft.accuracyM !== undefined && !pinAdjusted(draft)) {
    out.accuracyM = Math.min(ACCURACY_MAX_M, Math.max(0, Math.round(draft.accuracyM)))
  }
  return out
}

/** Landmark and access notes (Arabic only in this app). Create sends what is filled; edit also sends blanks, which clear. */
export function accessFields(
  draft: { landmarkAr?: string; accessNotesAr?: string },
  editing: boolean,
): Pick<FieldPlaceInput, 'landmarkAr' | 'accessNotesAr'> {
  const out: Pick<FieldPlaceInput, 'landmarkAr' | 'accessNotesAr'> = {}
  const landmark = draft.landmarkAr?.trim()
  const notes = draft.accessNotesAr?.trim()
  if (landmark || (editing && draft.landmarkAr !== undefined)) out.landmarkAr = landmark ?? ''
  if (notes || (editing && draft.accessNotesAr !== undefined)) out.accessNotesAr = notes ?? ''
  return out
}
