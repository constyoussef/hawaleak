import {
  EvidenceKind,
  EvidenceSource,
  LocationSource,
  LocationTargetType,
  UserRole,
} from '@prisma/client'

/** Evidence further than this from a VERIFIED pin disputes it (BL2a, ADR-053). */
export const DISPUTE_DISTANCE_M = 50

/**
 * Who may submit which kind of evidence, from where, about what. One table,
 * so the service and its tests read the same rule.
 *
 * - COLLECTOR: field staff (DATA_ENTRY, or an ADMIN in the staff app).
 * - ADMIN: an admin in the panel.
 * - OWNER: a PLACE_OWNER, about a place only; whether it is *their* place is
 *   the calling route's check (owner and business access, BL2c).
 * - COMMUNITY: the public correction report; no account, so no actor.
 */
export interface SubmitRule {
  kinds: EvidenceKind[]
  roles: UserRole[] | null // null = no account
  targets: LocationTargetType[]
}

const ALL_TARGETS: LocationTargetType[] = ['PLACE', 'BUILDING', 'ENTRANCE']

export const SUBMIT_RULES: Record<EvidenceSource, SubmitRule> = {
  COLLECTOR: {
    kinds: ['FIELD_GPS_AT_DOOR', 'STOREFRONT_PHOTO', 'PHONE_CONFIRMATION'],
    roles: [UserRole.DATA_ENTRY, UserRole.ADMIN],
    targets: ALL_TARGETS,
  },
  ADMIN: {
    kinds: ['ADMIN_CHECK', 'PHONE_CONFIRMATION', 'STOREFRONT_PHOTO'],
    roles: [UserRole.ADMIN],
    targets: ALL_TARGETS,
  },
  OWNER: {
    kinds: ['OWNER_PIN', 'CLAIM_PHOTO', 'STOREFRONT_PHOTO'],
    roles: [UserRole.PLACE_OWNER],
    targets: ['PLACE'],
  },
  COMMUNITY: {
    kinds: ['CORRECTION_REPORT'],
    roles: null,
    targets: ['PLACE'],
  },
}

/** Why a submission is refused, or null when it is allowed. */
export function submitProblem(
  source: EvidenceSource,
  kind: EvidenceKind,
  target: LocationTargetType,
  actorRole: UserRole | null,
): string | null {
  const rule = SUBMIT_RULES[source]
  if (!rule) return `Unknown evidence source ${source}`
  if (!rule.kinds.includes(kind)) return `${source} cannot submit ${kind} evidence`
  if (!rule.targets.includes(target)) return `${source} evidence cannot be about a ${target}`
  if (rule.roles === null) return actorRole === null ? null : `${source} evidence has no account`
  if (actorRole === null || !rule.roles.includes(actorRole))
    return `This account cannot submit ${source} evidence`
  return null
}

/** Kinds that carry a device or pin point (needs `lat` and `lng`). */
export const POINT_KINDS: ReadonlySet<EvidenceKind> = new Set([
  'FIELD_GPS_AT_DOOR',
  'OWNER_PIN',
])

/** The kinds whose far-away point disputes a VERIFIED pin. */
export const DISPUTING_KINDS = POINT_KINDS

/** The pin provenance an accepted piece of evidence gives the target (ADR-053). */
export function sourceForEvidence(kind: EvidenceKind): LocationSource {
  switch (kind) {
    case 'OWNER_PIN':
      return LocationSource.OWNER_PIN
    case 'FIELD_GPS_AT_DOOR':
      return LocationSource.FIELD_GPS
    case 'CORRECTION_REPORT':
      return LocationSource.CORRECTION
    default:
      return LocationSource.ADMIN_PIN
  }
}

/** The fields a proposal may touch, per target (the rest is a 400). */
const TEXT_FIELDS = [
  'street',
  'streetAr',
  'buildingNumber',
  'landmark',
  'landmarkAr',
] as const
export const PLACE_FIELDS = [
  'lat',
  'lng',
  ...TEXT_FIELDS,
  'accessNotes',
  'accessNotesAr',
  'buildingId',
  'floorId',
  'unitId',
  'entranceId',
] as const
export const BUILDING_FIELDS = ['lat', 'lng', ...TEXT_FIELDS] as const
export const ENTRANCE_FIELDS = ['lat', 'lng'] as const

export const FIELDS_BY_TARGET: Record<LocationTargetType, readonly string[]> = {
  PLACE: PLACE_FIELDS,
  BUILDING: BUILDING_FIELDS,
  ENTRANCE: ENTRANCE_FIELDS,
}

/**
 * What accepting would write: `proposed` when set, otherwise the evidence's
 * own point for the kinds whose point *is* the proposal (a door fix, an
 * owner's pin, a correction's pin).
 */
export function effectiveProposal(ev: {
  kind: EvidenceKind
  lat: number | null
  lng: number | null
  proposed: unknown
}): Record<string, unknown> {
  const proposed =
    ev.proposed && typeof ev.proposed === 'object' && !Array.isArray(ev.proposed)
      ? { ...(ev.proposed as Record<string, unknown>) }
      : {}
  if (
    proposed.lat === undefined &&
    ev.lat !== null &&
    ev.lng !== null &&
    (POINT_KINDS.has(ev.kind) || ev.kind === 'CORRECTION_REPORT')
  ) {
    proposed.lat = ev.lat
    proposed.lng = ev.lng
  }
  return proposed
}

/** The point an evidence row speaks about, or null. */
export const evidencePoint = (ev: Parameters<typeof effectiveProposal>[0]) => {
  const p = effectiveProposal(ev)
  return typeof p.lat === 'number' && typeof p.lng === 'number'
    ? { lat: p.lat, lng: p.lng }
    : null
}
