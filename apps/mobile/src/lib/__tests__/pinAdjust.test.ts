import {
  PIN_MOVED_M,
  accessFields,
  distanceM,
  pinAdjusted,
  pinFields,
} from '../pinAdjust'

const FIX = { lat: 30.5, lng: 31.8 }
// ~1.11 m per 1e-5 deg of latitude.
const north = (m: number) => FIX.lat + m / 111_195

describe('distanceM', () => {
  it('is about 111 km per degree of latitude and 0 for the same point', () => {
    expect(distanceM(FIX, FIX)).toBe(0)
    expect(
      distanceM({ lat: 30, lng: 31 }, { lat: 31, lng: 31 }),
    ).toBeGreaterThan(111_000)
    expect(distanceM({ lat: 30, lng: 31 }, { lat: 31, lng: 31 })).toBeLessThan(
      111_400,
    )
  })
})

describe('pinAdjusted', () => {
  it('is false for a pin on the fix or within 5 m, true beyond', () => {
    const base = { ...FIX, fixLat: FIX.lat, fixLng: FIX.lng }
    expect(pinAdjusted(base)).toBe(false)
    expect(pinAdjusted({ ...base, lat: north(PIN_MOVED_M - 1) })).toBe(false)
    expect(pinAdjusted({ ...base, lat: north(PIN_MOVED_M + 1) })).toBe(true)
  })
  it('treats an old draft without a fix as unmoved, and no point as unmoved', () => {
    expect(pinAdjusted({ ...FIX })).toBe(false)
    expect(pinAdjusted({})).toBe(false)
  })
})

describe('pinFields (the accuracyM payload)', () => {
  it('sends the fix accuracy as a whole number when the pin was not moved', () => {
    expect(
      pinFields({ ...FIX, accuracyM: 7.6, fixLat: FIX.lat, fixLng: FIX.lng }),
    ).toEqual({
      lat: FIX.lat,
      lng: FIX.lng,
      accuracyM: 8,
    })
    // Drafts saved before the adjust step have no fix coordinates.
    expect(pinFields({ ...FIX, accuracyM: 3.2 })).toEqual({
      ...FIX,
      accuracyM: 3,
    })
  })
  it('omits accuracyM when the pin was panned more than 5 m', () => {
    const moved = pinFields({
      lat: north(12),
      lng: FIX.lng,
      accuracyM: 5,
      fixLat: FIX.lat,
      fixLng: FIX.lng,
    })
    expect(moved).toEqual({ lat: north(12), lng: FIX.lng })
    expect(moved).not.toHaveProperty('accuracyM')
  })
  it('omits accuracyM when there is no fix accuracy (edit without a new fix)', () => {
    expect(pinFields({ ...FIX })).toEqual(FIX)
  })
  it('keeps accuracyM inside 0-5000', () => {
    expect(pinFields({ ...FIX, accuracyM: 99999 })?.accuracyM).toBe(5000)
    expect(pinFields({ ...FIX, accuracyM: 0 })?.accuracyM).toBe(0)
  })
  it('is null without a point', () => {
    expect(pinFields({})).toBeNull()
  })
})

describe('accessFields', () => {
  it('create sends only what is filled, trimmed', () => {
    expect(
      accessFields({ landmarkAr: ' جنب البنك ', accessNotesAr: '' }, false),
    ).toEqual({ landmarkAr: 'جنب البنك' })
    expect(accessFields({}, false)).toEqual({})
  })
  it('edit sends blanks too, so clearing works; untouched (undefined) is left alone', () => {
    expect(
      accessFields({ landmarkAr: '', accessNotesAr: 'الدور التاني' }, true),
    ).toEqual({
      landmarkAr: '',
      accessNotesAr: 'الدور التاني',
    })
    expect(accessFields({}, true)).toEqual({})
  })
})
