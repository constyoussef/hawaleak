import { BranchStatus, BusinessStatus } from '@prisma/client'
import { LIVE_AREA, PUBLIC_PLACE, PUBLISHED_PLACE, PUBLISHED_PLACE_SQL } from './area.service'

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

  describe('owner-created drafts (P2.6) are never public', () => {
    type P = { branchStatus: BranchStatus; business: { status: BusinessStatus; hiddenAt: Date | null } | null }
    // The filter, evaluated by hand on a place shaped like the query sees it.
    const published = (p: P) =>
      (PUBLISHED_PLACE.branchStatus.in as BranchStatus[]).includes(p.branchStatus) &&
      PUBLISHED_PLACE.OR.some((c) =>
        'businessId' in c ? p.business === null : p.business?.status === BusinessStatus.ACTIVE && p.business.hiddenAt === null,
      )
    const biz = (status: BusinessStatus) => ({ status, hiddenAt: null })

    it('excludes a DRAFT branch of a DRAFT business', () => {
      expect(published({ branchStatus: BranchStatus.DRAFT, business: biz(BusinessStatus.DRAFT) })).toBe(false)
    })

    it('excludes a DRAFT business even if its branch were ACTIVE', () => {
      expect(published({ branchStatus: BranchStatus.ACTIVE, business: biz(BusinessStatus.DRAFT) })).toBe(false)
    })

    it('excludes a DRAFT branch of an ACTIVE business', () => {
      expect(published({ branchStatus: BranchStatus.DRAFT, business: biz(BusinessStatus.ACTIVE) })).toBe(false)
    })

    it('still shows an approved place (ACTIVE branch, ACTIVE business)', () => {
      expect(published({ branchStatus: BranchStatus.ACTIVE, business: biz(BusinessStatus.ACTIVE) })).toBe(true)
    })

    it('the raw SQL form lists the same statuses and requires an ACTIVE business', () => {
      const sql = PUBLISHED_PLACE_SQL.sql
      expect(sql).toContain("\"branchStatus\" IN ('ACTIVE', 'TEMPORARILY_CLOSED')")
      expect(sql).toContain("status = 'ACTIVE'")
      expect(sql).not.toContain('DRAFT')
    })
  })
})
