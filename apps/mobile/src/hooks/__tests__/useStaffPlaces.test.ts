import { withFieldFlag } from '../useStaffPlaces'

jest.mock('@/lib/api', () => ({ api: {} }))

const base = { name: 'x', lat: 30.5, lng: 31.8 }

describe('withFieldFlag', () => {
  it('a new place is always field-collected', () => {
    expect(withFieldFlag(base, true).fieldCollected).toBe(true)
    expect(withFieldFlag({ ...base, accuracyM: 6 }, true)).toMatchObject({ fieldCollected: true, accuracyM: 6 })
  })
  it('an edit is field-collected only when it brings a GPS accuracy', () => {
    expect(withFieldFlag({ ...base, accuracyM: 6 }, false)).toMatchObject({ fieldCollected: true, accuracyM: 6 })
    expect(withFieldFlag(base, false)).not.toHaveProperty('fieldCollected')
  })
})
