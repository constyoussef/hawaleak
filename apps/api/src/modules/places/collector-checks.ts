import type { DuplicateMatch } from '../business/drafts.service'
import { phoneKey } from '../business/drafts.service'
import { haversineKm } from './geo'

/** The fix and the saved pin must be within this many metres (ADR-019). */
export const GPS_WITHIN_M = 50
/** A fix at least this accurate is fine; the staff app warns above it (ADR-019). */
export const ACCURACY_OK_M = 30

/**
 * The automatic checks stored in `LocationEvidence.checks` for a collector's
 * new place (BL2b, ADR-019). They flag the review queue item and never
 * block saving. `null` means "could not be checked" (no fix was sent).
 */
export interface CollectorChecks {
  /** The raw fix was sent (clients with `place-duplicates`). */
  hasGpsFix: boolean
  /** Fix to saved pin, in metres. Null without a fix. */
  gpsDistanceM: number | null
  gpsWithin50m: boolean | null
  /** Accuracy of the fix (or of the pin's reading) is at most 30 m. */
  accuracyOk: boolean | null
  hasStorefrontPhoto: boolean
  hasPhone: boolean
  hasHours: boolean
  duplicateCandidates: { id: string; distanceM: number; reason: DuplicateMatch['reason'] }[]
  /** The collector chose "it is a different place" over the candidates. */
  confirmedNotDuplicate: boolean
}

export interface CheckInput {
  pin: { lat: number; lng: number }
  fix: { lat: number; lng: number; accuracyM: number } | null
  /** Accuracy sent next to the pin (older apps), used when there is no fix. */
  pinAccuracyM: number | null | undefined
  coverImage?: string | null
  phone?: string | null
  openHours?: string | null
  weeklyHoursRows: number
  candidates: DuplicateMatch[]
  confirmedNotDuplicate: boolean
}

export function collectorChecks(input: CheckInput): CollectorChecks {
  const accuracy = input.fix?.accuracyM ?? input.pinAccuracyM ?? null
  const distance = input.fix
    ? Math.round(haversineKm(input.fix.lat, input.fix.lng, input.pin.lat, input.pin.lng) * 1000)
    : null
  return {
    hasGpsFix: !!input.fix,
    gpsDistanceM: distance,
    gpsWithin50m: distance === null ? null : distance <= GPS_WITHIN_M,
    accuracyOk: accuracy === null ? null : accuracy <= ACCURACY_OK_M,
    hasStorefrontPhoto: !!input.coverImage?.trim(),
    hasPhone: phoneKey(input.phone) !== null,
    hasHours: input.weeklyHoursRows > 0 || !!input.openHours?.trim(),
    duplicateCandidates: input.candidates.map((c) => ({
      id: c.id,
      distanceM: c.distanceM,
      reason: c.reason,
    })),
    confirmedNotDuplicate: input.confirmedNotDuplicate,
  }
}
