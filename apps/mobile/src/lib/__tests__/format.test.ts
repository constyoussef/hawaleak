import { PlaceType } from '@hawaleak/types'
import { crowdLabel, displayName, formatDistance, placeTypeLabel } from '../format'

describe('formatDistance', () => {
  it('shows metres under 1 km, rounded to 10 m', () => {
    expect(formatDistance(0.25)).toBe('250 م')
    expect(formatDistance(0.004)).toBe('10 م')
    expect(formatDistance(0.996)).toBe('1000 م')
  })

  it('shows one decimal under 10 km and whole km beyond', () => {
    expect(formatDistance(1.24)).toBe('1.2 كم')
    expect(formatDistance(9.96)).toBe('10.0 كم')
    expect(formatDistance(12.6)).toBe('13 كم')
  })
})

describe('labels', () => {
  it('maps crowd levels and falls back to LOW', () => {
    expect(crowdLabel('HIGH')).toBe('مزدحم جداً')
    expect(crowdLabel('BOGUS' as 'LOW')).toBe('هادئ الآن')
  })

  it('maps every place type', () => {
    for (const t of Object.values(PlaceType)) expect(placeTypeLabel(t)).not.toBe(t)
  })

  it('prefers the Arabic name', () => {
    expect(displayName({ name: 'Sukoon', nameAr: 'سكون' })).toBe('سكون')
    expect(displayName({ name: 'Sukoon', nameAr: null })).toBe('Sukoon')
  })
})
