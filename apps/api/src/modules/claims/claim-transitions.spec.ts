import { ClaimStatus } from '@prisma/client'
import { OPEN_CLAIM_STATUSES, canMoveClaim } from './claim-transitions'

const S = ClaimStatus
const ALL = Object.values(ClaimStatus)

const ALLOWED: [ClaimStatus, ClaimStatus[]][] = [
  [S.PENDING, [S.UNDER_REVIEW, S.MORE_INFO_REQUIRED, S.APPROVED, S.REJECTED, S.WITHDRAWN]],
  [S.UNDER_REVIEW, [S.MORE_INFO_REQUIRED, S.APPROVED, S.REJECTED, S.WITHDRAWN]],
  [S.MORE_INFO_REQUIRED, [S.UNDER_REVIEW, S.WITHDRAWN, S.REJECTED]],
  [S.APPROVED, []],
  [S.REJECTED, []],
  [S.WITHDRAWN, []],
]

describe('canMoveClaim', () => {
  it.each(ALLOWED.flatMap(([from, tos]) => ALL.map((to) => [from, to, tos.includes(to)] as const)))(
    '%s -> %s is %s',
    (from, to, ok) => {
      expect(canMoveClaim(from, to)).toBe(ok)
    },
  )

  it('covers every status', () => {
    expect(ALLOWED.map(([f]) => f).sort()).toEqual([...ALL].sort())
  })
})

describe('OPEN_CLAIM_STATUSES', () => {
  it('is exactly the statuses a claim can still leave', () => {
    expect([...OPEN_CLAIM_STATUSES].sort()).toEqual(
      ALL.filter((s) => ALLOWED.find(([f]) => f === s)![1].length > 0).sort(),
    )
  })
})
