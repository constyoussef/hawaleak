import { ClaimStatus } from '@prisma/client'

/**
 * Which status a claim may move to from each status. One table for the
 * claimant routes (P2.5) and the officer routes (P2.7), so the two sides
 * can't disagree. A decided claim (APPROVED, REJECTED, WITHDRAWN) is final.
 */
const ALLOWED: Record<ClaimStatus, readonly ClaimStatus[]> = {
  [ClaimStatus.PENDING]: [
    ClaimStatus.UNDER_REVIEW,
    ClaimStatus.MORE_INFO_REQUIRED,
    ClaimStatus.APPROVED,
    ClaimStatus.REJECTED,
    ClaimStatus.WITHDRAWN,
  ],
  [ClaimStatus.UNDER_REVIEW]: [
    ClaimStatus.MORE_INFO_REQUIRED,
    ClaimStatus.APPROVED,
    ClaimStatus.REJECTED,
    ClaimStatus.WITHDRAWN,
  ],
  [ClaimStatus.MORE_INFO_REQUIRED]: [
    ClaimStatus.UNDER_REVIEW,
    ClaimStatus.WITHDRAWN,
    ClaimStatus.REJECTED,
  ],
  [ClaimStatus.APPROVED]: [],
  [ClaimStatus.REJECTED]: [],
  [ClaimStatus.WITHDRAWN]: [],
}

/** A claim still in play: it counts against limits and can be withdrawn. */
export const OPEN_CLAIM_STATUSES: ClaimStatus[] = [
  ClaimStatus.PENDING,
  ClaimStatus.UNDER_REVIEW,
  ClaimStatus.MORE_INFO_REQUIRED,
]

export function canMoveClaim(from: ClaimStatus, to: ClaimStatus): boolean {
  return ALLOWED[from].includes(to)
}
