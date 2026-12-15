import { LocationSource, LocationStatus } from '@prisma/client'

/**
 * Where a staff-written pin came from (ADR-053): the field tool's GPS fix
 * (it sends the fix's accuracy) or a point typed/picked in the admin. Never
 * taken from the body.
 */
export function pinSource(fieldCollected: boolean | undefined, accuracyM: number | undefined) {
  return fieldCollected && accuracyM !== undefined
    ? LocationSource.FIELD_GPS
    : LocationSource.ADMIN_PIN
}

/** Whether a write moves the stored point (compared with it, not mere presence). */
export const pointMoved = (
  current: { lat: number; lng: number },
  next: { lat?: number; lng?: number },
) =>
  (next.lat !== undefined && next.lat !== current.lat) ||
  (next.lng !== undefined && next.lng !== current.lng)

/**
 * The location-state columns of a moved pin (ADR-053, BL1.4), shared by
 * places, buildings and entrances: new provenance, version bump, and a
 * VERIFIED pin is no longer verified.
 */
export function pinMoveData(
  current: { locationStatus: LocationStatus },
  source: LocationSource,
  accuracyM: number | null | undefined,
) {
  return {
    locationSource: source,
    locationAccuracyM: accuracyM ?? null,
    locationVersion: { increment: 1 },
    ...(current.locationStatus === LocationStatus.VERIFIED && {
      locationStatus: LocationStatus.UNVERIFIED,
      locationVerifiedAt: null,
      locationVerifiedById: null,
    }),
  }
}
