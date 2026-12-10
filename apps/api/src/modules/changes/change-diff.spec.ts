import { ChangeSource, UserRole } from '@prisma/client'
import {
  diffFields,
  diffSchedule,
  isRevertible,
  needsReview,
  ownerActor,
  scheduleValue,
  staffActor,
} from './change-diff'

describe('change log diff (M1.4)', () => {
  it('logs only fields whose value changes, as JSON', () => {
    const before = { name: 'A', phone: null, images: ['x'], verifiedAt: null, updatedAt: new Date() }
    const at = new Date('2026-12-11T10:00:00Z')
    expect(
      diffFields(before, {
        name: 'A',
        phone: '0100',
        images: ['x', 'y'],
        verifiedAt: at,
        updatedAt: new Date(),
        notes: undefined,
      }),
    ).toEqual([
      { field: 'phone', oldValue: null, newValue: '0100' },
      { field: 'images', oldValue: ['x'], newValue: ['x', 'y'] },
      { field: 'verifiedAt', oldValue: null, newValue: '2026-12-11T10:00:00.000Z' },
    ])
  })

  it('compares attributes key by key and skips the legacy mirrors written with them', () => {
    const before = { attributes: { delivery: true, wifi: false }, type: 'CAFE', hasFreeWifi: false }
    const data = {
      attributes: { delivery: true, wifi: true, seats: 20 },
      type: 'CAFE',
      hasFreeWifi: true,
      categoryId: 'cat_cafe',
    }
    expect(diffFields({ ...before, categoryId: 'cat_cafe' }, data)).toEqual([
      { field: 'attributes.seats', oldValue: null, newValue: 20 },
      { field: 'attributes.wifi', oldValue: false, newValue: true },
    ])
  })

  it('a legacy column written alone (owner hasDelivery) is logged as itself', () => {
    expect(diffFields({ hasDelivery: false }, { hasDelivery: true })).toEqual([
      { field: 'hasDelivery', oldValue: false, newValue: true },
    ])
  })

  it('schedules compare regardless of row order; exceptions by date', () => {
    const a = scheduleValue(
      [
        { weekday: 2, opensMin: 600, closesMin: 900 },
        { weekday: 1, opensMin: 600, closesMin: 900 },
      ],
      [{ startsOn: new Date('2027-03-01T00:00:00Z'), endsOn: new Date('2027-03-30T00:00:00Z'), closed: true }],
    )
    const b = scheduleValue(
      [
        { weekday: 1, opensMin: 600, closesMin: 900 },
        { weekday: 2, opensMin: 600, closesMin: 900 },
      ],
      [{ startsOn: '2027-03-01', endsOn: '2027-03-30', closed: true, opensMin: null }],
    )
    expect(diffSchedule(a, b)).toEqual([])
    const c = scheduleValue([{ weekday: 1, opensMin: 540, closesMin: 900 }], [])
    expect(diffSchedule(a, c)).toEqual([{ field: 'hours', oldValue: a, newValue: c }])
  })

  it('sources: data entry and fieldCollected are collectors, admins are staff, owners are owners', () => {
    expect(staffActor({ sub: 'a', role: UserRole.ADMIN }).source).toBe(ChangeSource.STAFF)
    expect(staffActor({ sub: 'a', role: UserRole.ADMIN }, true).source).toBe(ChangeSource.COLLECTOR)
    expect(staffActor({ sub: 'd', role: UserRole.DATA_ENTRY }).source).toBe(ChangeSource.COLLECTOR)
    expect(ownerActor('o')).toEqual({ id: 'o', role: UserRole.PLACE_OWNER, source: ChangeSource.OWNER })
  })

  it('only owner phone/WhatsApp changes need review', () => {
    expect(needsReview(ownerActor('o'), 'phone')).toBe(true)
    expect(needsReview(ownerActor('o'), 'whatsapp')).toBe(true)
    expect(needsReview(ownerActor('o'), 'menuUrl')).toBe(false)
    expect(needsReview(staffActor({ sub: 'a', role: UserRole.ADMIN }), 'phone')).toBe(false)
  })

  it('creation, moves, stamps, overrides and practices are not revertible', () => {
    for (const f of ['created', 'categoryId', 'areaId', 'lat', 'verifiedAt', 'statusOverride', 'practice:d1'])
      expect(isRevertible(f)).toBe(false)
    for (const f of ['phone', 'images', 'hours', 'attributes.wifi']) expect(isRevertible(f)).toBe(true)
  })
})
