import { ACCURACY_OK_M, GPS_WITHIN_M, collectorChecks, type CheckInput } from './collector-checks'

const base: CheckInput = {
  pin: { lat: 30.7, lng: 31.8 },
  fix: { lat: 30.7, lng: 31.8, accuracyM: 10 },
  pinAccuracyM: undefined,
  coverImage: 'https://img/x.jpg',
  phone: '01012345678',
  openHours: null,
  weeklyHoursRows: 3,
  candidates: [],
  confirmedNotDuplicate: false,
}
/** Degrees of latitude for `m` metres. */
const dLat = (m: number) => m / 111_195

describe('collectorChecks (BL2b, ADR-019)', () => {
  it('passes everything for a good entry', () => {
    expect(collectorChecks(base)).toEqual({
      hasGpsFix: true,
      gpsDistanceM: 0,
      gpsWithin50m: true,
      accuracyOk: true,
      hasStorefrontPhoto: true,
      hasPhone: true,
      hasHours: true,
      duplicateCandidates: [],
      confirmedNotDuplicate: false,
    })
  })

  it('gpsWithin50m: inside at 45 m, outside at 55 m', () => {
    const at = (m: number) => collectorChecks({ ...base, fix: { lat: 30.7 + dLat(m), lng: 31.8, accuracyM: 5 } })
    expect(GPS_WITHIN_M).toBe(50)
    expect(at(45)).toMatchObject({ gpsWithin50m: true, gpsDistanceM: 45 })
    expect(at(55)).toMatchObject({ gpsWithin50m: false, gpsDistanceM: 55 })
  })

  it('accuracyOk: 30 m is fine, 31 m is not', () => {
    const acc = (accuracyM: number) => collectorChecks({ ...base, fix: { ...base.fix!, accuracyM } })
    expect(ACCURACY_OK_M).toBe(30)
    expect(acc(30).accuracyOk).toBe(true)
    expect(acc(31).accuracyOk).toBe(false)
  })

  it('without a fix the distance is unknown (null) and accuracy comes from the pin reading', () => {
    expect(collectorChecks({ ...base, fix: null, pinAccuracyM: 12 })).toMatchObject({
      hasGpsFix: false,
      gpsDistanceM: null,
      gpsWithin50m: null,
      accuracyOk: true,
    })
    expect(collectorChecks({ ...base, fix: null, pinAccuracyM: 80 }).accuracyOk).toBe(false)
    expect(collectorChecks({ ...base, fix: null, pinAccuracyM: undefined }).accuracyOk).toBeNull()
  })

  it('hasStorefrontPhoto, hasPhone and hasHours each fail on their own', () => {
    expect(collectorChecks({ ...base, coverImage: null }).hasStorefrontPhoto).toBe(false)
    expect(collectorChecks({ ...base, coverImage: '  ' }).hasStorefrontPhoto).toBe(false)
    expect(collectorChecks({ ...base, phone: null }).hasPhone).toBe(false)
    expect(collectorChecks({ ...base, phone: '12' }).hasPhone).toBe(false)
    expect(collectorChecks({ ...base, weeklyHoursRows: 0, openHours: null }).hasHours).toBe(false)
    expect(collectorChecks({ ...base, weeklyHoursRows: 0, openHours: '9-5' }).hasHours).toBe(true)
  })

  it('records only id, distance and reason of each candidate (no names, no phone)', () => {
    const out = collectorChecks({
      ...base,
      confirmedNotDuplicate: true,
      candidates: [
        { id: 'p1', name: 'A', nameAr: null, lat: 1, lng: 2, distanceM: 20, businessStatus: null, reason: 'name' },
      ],
    })
    expect(out.duplicateCandidates).toEqual([{ id: 'p1', distanceM: 20, reason: 'name' }])
    expect(out.confirmedNotDuplicate).toBe(true)
  })
})
