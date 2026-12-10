import { BranchStatus, BusinessStatus } from '@prisma/client'
import { LIVE_AREA, PUBLIC_PLACE, PUBLISHED_PLACE } from './area.service'

describe('PUBLISHED_PLACE / PUBLIC_PLACE (P2.1)', () => {
  it('shows only ACTIVE and TEMPORARILY_CLOSED branches', () => {
    expect(PUBLISHED_PLACE.branchStatus.in).toEqual([
      BranchStatus.ACTIVE,
      BranchStatus.TEMPORARILY_CLOSED,
    ])
  })

  it('allows a place with no business, or one whose business is ACTIVE and not hidden', () => {
    expect(PUBLISHED_PLACE.OR).toEqual([
      { businessId: null },
      {
        business: {
          is: { status: BusinessStatus.ACTIVE, hiddenAt: null },
        },
      },
    ])
  })

  it('PUBLIC_PLACE is the LIVE area plus the published filter', () => {
    expect(PUBLIC_PLACE).toEqual({ ...LIVE_AREA, ...PUBLISHED_PLACE })
    expect(PUBLIC_PLACE.area).toEqual({ status: 'LIVE' })
  })
})
