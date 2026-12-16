import { ConflictException } from '@nestjs/common'
import { BusinessRole, ClaimChannel, ClaimStatus, MembershipStatus, type Prisma } from '@prisma/client'
import { markVerified } from '../business/lifecycle'
import { CARD_SOURCES, isMember, joinBusiness, lockPlaceBusiness } from '../business/memberships'

/** Card-created members per business (ADR-012; P1.4 counts memberships). */
export const MAX_PLACE_OWNERS = 3

export const ALREADY_OWNER = 'Already an owner of this place'

/**
 * The shared core of redeeming a claim card, in the caller's transaction:
 * locks the place's business (creating one if the place has none), refuses
 * a member who is already in and a business that has its three card
 * members, consumes the code (single use, race-safe), joins the user (the
 * first member becomes Owner, later ones Admins), records an APPROVED card
 * claim and marks the business verified. `invalid` builds the one error for
 * an unknown, used, revoked or expired code. Returns the business id.
 *
 * Used by `POST /auth/owner/claim` (a new or owner account, with password)
 * and `POST /me/claim-card` (the signed-in account).
 */
export async function redeemClaimCard(
  tx: Prisma.TransactionClient,
  owner: { id: string },
  claimCode: { id: string; placeId: string },
  now: Date,
  invalid: () => Error,
): Promise<string> {
  const businessId = await lockPlaceBusiness(tx, claimCode.placeId)
  if (!businessId) throw invalid()
  // Both refusals happen before the code is consumed.
  if (await isMember(tx, businessId, owner.id)) throw new ConflictException(ALREADY_OWNER)
  const count = await tx.businessMembership.count({
    where: { businessId, status: MembershipStatus.ACTIVE, source: { in: CARD_SOURCES } },
  })
  if (count >= MAX_PLACE_OWNERS) {
    throw new ConflictException('This place already has the maximum number of owners')
  }
  // Race-safe single use: only one concurrent redeemer gets count === 1.
  const claimed = await tx.claimCode.updateMany({
    where: { id: claimCode.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now, usedById: owner.id },
  })
  if (claimed.count !== 1) throw invalid()
  const hasOwner = await tx.businessMembership.count({
    where: { businessId, status: MembershipStatus.ACTIVE, role: BusinessRole.OWNER },
  })
  await joinBusiness(tx, {
    businessId,
    userId: owner.id,
    role: hasOwner ? BusinessRole.ADMIN : BusinessRole.OWNER,
    source: 'CARD',
    placeIds: [],
    actor: { id: owner.id, domain: 'business' },
    reason: `Claim card for place ${claimCode.placeId}`,
    conflictMessage: ALREADY_OWNER,
  })
  // The card is the proof: an APPROVED claim request (no decider) and a
  // verified business.
  await tx.claimRequest.create({
    data: {
      businessId,
      placeId: claimCode.placeId,
      claimantId: owner.id,
      channel: ClaimChannel.CARD,
      status: ClaimStatus.APPROVED,
      claimCodeId: claimCode.id,
      decidedAt: now,
    },
  })
  await markVerified(tx, {
    businessId,
    actor: { id: owner.id, domain: 'business' },
    reason: `Claim card for place ${claimCode.placeId}`,
  })
  return businessId
}
