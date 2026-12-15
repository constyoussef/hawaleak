import {
  EvidenceKind,
  EvidenceSource,
  EvidenceStatus,
  LocationTargetType,
  Prisma,
} from '@prisma/client'
import { haversineKm } from '../places/geo'

/**
 * A staff pin move applied at once (BL1.4 behaviour) also leaves one
 * ACCEPTED evidence row, so a target's location history is complete
 * (BL2a). `ADMIN_CHECK` from the admin panel, `FIELD_GPS_AT_DOOR` (with its
 * accuracy) from the staff app. Never PENDING: a direct move waits for no
 * review. Runs inside the writer's own transaction; creates no PlaceChange
 * row (the writer logs the move itself).
 */
export async function recordDirectMove(
  tx: Prisma.TransactionClient,
  target: { type: LocationTargetType; id: string },
  move: {
    from: { lat: number; lng: number; locationVersion: number }
    to: { lat?: number; lng?: number }
    fieldGps: boolean
    accuracyM?: number | null
    actorId: string | null
  },
) {
  const lat = move.to.lat ?? move.from.lat
  const lng = move.to.lng ?? move.from.lng
  await tx.locationEvidence.create({
    data: {
      targetType: target.type,
      ...(target.type === 'PLACE'
        ? { placeId: target.id }
        : target.type === 'BUILDING'
          ? { buildingId: target.id }
          : { entranceId: target.id }),
      kind: move.fieldGps ? EvidenceKind.FIELD_GPS_AT_DOOR : EvidenceKind.ADMIN_CHECK,
      source: move.fieldGps ? EvidenceSource.COLLECTOR : EvidenceSource.ADMIN,
      submittedById: move.actorId,
      lat,
      lng,
      accuracyM: move.fieldGps ? (move.accuracyM ?? null) : null,
      baseVersion: move.from.locationVersion,
      distanceFromPinM: Math.round(
        haversineKm(move.from.lat, move.from.lng, lat, lng) * 1000,
      ),
      status: EvidenceStatus.ACCEPTED,
      reviewedById: move.actorId,
      reviewedAt: new Date(),
      decisionReason: 'direct staff edit',
    },
  })
}
