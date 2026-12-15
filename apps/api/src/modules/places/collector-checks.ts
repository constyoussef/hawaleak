import { type DuplicateMatch, phoneKey } from './duplicates'
import { haversineKm } from './geo'

/** The fix and the saved pin must be within this many metres (ADR-019). */
export const GPS_WITHIN_M = 50
/** A fix at least this accurate is fine; the staff app warns above it (ADR-019). */
export const ACCURACY_OK_M = 30
/**
 * A fix this old or older is not "fresh". Old fixes are not rejected (a
 * quick-add draft can be saved later); the review sees that it is not fresh.
 */
export const FIX_MAX_AGE_MS = 10 * 60_000
/**
 * Device clocks drift. A fix timestamped up to this far ahead of the server
 * still counts as fresh; further ahead is impossible, so it is recorded as
 * not fresh (never rejected: checks never block saving).
 */
export const FIX_CLOCK_SKEW_MS = 2 * 60_000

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
  /**
   * The fix was taken at most 10 minutes before saving (and not from the
   * future beyond clock skew). Null without a fix.
   */
  fixFresh: boolean | null
  hasStorefrontPhoto: boolean
  hasPhone: boolean
  hasHours: boolean
  duplicateCandidates: { id: string; distanceM: number; reason: DuplicateMatch['reason'] }[]
  /** The collector chose "it is a different place" over the candidates. */
  confirmedNotDuplicate: boolean
}

export interface CheckInput {
  pin: { lat: number; lng: number }
  fix: { lat: number; lng: number; accuracyM: number; at: Date } | null
  /** Accuracy sent next to the pin (older apps), used when there is no fix. */
  pinAccuracyM: number | null | undefined
  coverImage?: string | null
  phone?: string | null
  openHours?: string | null
  weeklyHoursRows: number
  candidates: DuplicateMatch[]
  confirmedNotDuplicate: boolean
  /** The saving time; tests pass it, the default is now. */
  now?: Date
}

export function collectorChecks(input: CheckInput): CollectorChecks {
  // The same rounded value that is stored, so the reviewer never sees 30
  // next to "not accurate enough".
  const rawAccuracy = input.fix?.accuracyM ?? input.pinAccuracyM ?? null
  const accuracy = rawAccuracy === null ? null : Math.round(rawAccuracy)
  const ageMs = input.fix ? (input.now ?? new Date()).getTime() - input.fix.at.getTime() : null
  const distance = input.fix
    ? Math.round(haversineKm(input.fix.lat, input.fix.lng, input.pin.lat, input.pin.lng) * 1000)
    : null
  return {
    hasGpsFix: !!input.fix,
    gpsDistanceM: distance,
    gpsWithin50m: distance === null ? null : distance <= GPS_WITHIN_M,
    accuracyOk: accuracy === null ? null : accuracy <= ACCURACY_OK_M,
    fixFresh: ageMs === null ? null : ageMs <= FIX_MAX_AGE_MS && ageMs >= -FIX_CLOCK_SKEW_MS,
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
