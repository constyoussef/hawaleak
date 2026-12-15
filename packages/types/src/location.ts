import { z } from 'zod'

/** What evidence is about (BL2a, ADR-053). */
export type LocationTargetType = 'PLACE' | 'BUILDING' | 'ENTRANCE'

export type EvidenceKind =
  | 'FIELD_GPS_AT_DOOR'
  | 'STOREFRONT_PHOTO'
  | 'OWNER_PIN'
  | 'ADMIN_CHECK'
  | 'PHONE_CONFIRMATION'
  | 'CLAIM_PHOTO'
  | 'CORRECTION_REPORT'

export type EvidenceSource = 'COLLECTOR' | 'OWNER' | 'ADMIN' | 'COMMUNITY'
export type EvidenceStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED'

export type CorrectionKind =
  | 'WRONG_LOCATION'
  | 'WRONG_ENTRANCE'
  | 'WRONG_ADDRESS'
  | 'WRONG_HOURS'
  | 'WRONG_PHONE'
  | 'PERMANENTLY_CLOSED'
  | 'MOVED'
  | 'OTHER'

export type CorrectionStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED'

const text = (max: number) => z.string().trim().min(1).max(max)

/**
 * What a piece of location evidence proposes to change (`proposed` on
 * LocationEvidence). Every key is optional; unknown keys are rejected so a
 * proposal can never smuggle a column in. A point needs both lat and lng.
 * Building links (floor, unit, entrance) are checked against the place's
 * building when a reviewer applies the proposal, not here.
 */
export const locationProposedSchema = z
  .object({
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    street: text(120).optional(),
    streetAr: text(120).optional(),
    buildingNumber: text(20).optional(),
    landmark: text(120).optional(),
    landmarkAr: text(120).optional(),
    accessNotes: text(300).optional(),
    accessNotesAr: text(300).optional(),
    buildingId: text(64).nullable().optional(),
    floorId: text(64).nullable().optional(),
    unitId: text(64).nullable().optional(),
    entranceId: text(64).nullable().optional(),
  })
  .strict()
  .refine((p) => (p.lat === undefined) === (p.lng === undefined), {
    message: 'lat and lng go together',
  })

export type LocationProposed = z.infer<typeof locationProposedSchema>
