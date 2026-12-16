import { BusinessStatus, VerificationStatus, type Prisma } from '@prisma/client'
import { OPEN_CLAIM_STATUSES } from './claim-transitions'

/**
 * A draft business whose only open claim just ended without a decision
 * (withdrawn by the claimant, or by the "more information" timeout) goes
 * back from PENDING to UNVERIFIED, so its owner can send it for review
 * again (`submit` only takes UNVERIFIED or REJECTED). Run in the same
 * transaction as the claim change. Does nothing for a live business, or
 * while another claim for it is still open.
 */
export async function reopenDraftIfNoOpenClaim(tx: Pick<Prisma.TransactionClient, 'business'>, businessId: string) {
  await tx.business.updateMany({
    where: {
      id: businessId,
      status: BusinessStatus.DRAFT,
      verification: VerificationStatus.PENDING,
      claimRequests: { none: { status: { in: OPEN_CLAIM_STATUSES } } },
    },
    data: { verification: VerificationStatus.UNVERIFIED, version: { increment: 1 } },
  })
}
