import type { AttributeDefinition } from '@hawaleak/types'
import { crowdLabel, displayName, formatDistance, isNightInCairo, keyAttribute, openStatusLabel, relativeUpdateLabel, statusHeadline } from '../format'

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

  it('prefers the Arabic name', () => {
    expect(displayName({ name: 'Sukoon', nameAr: 'سكون' })).toBe('سكون')
    expect(displayName({ name: 'Sukoon', nameAr: null })).toBe('Sukoon')
  })
})

describe('openStatusLabel', () => {
  // January: Cairo is UTC+2 (no DST), so the expected clock times are exact.
  const now = new Date('2027-01-09T20:00:00Z') // Sat 22:00 Cairo

  it('is unknown without structured hours', () => {
    expect(openStatusLabel(null, now)).toEqual({ text: 'المواعيد غير متاحة', tone: 'unknown' })
  })

  it('open with a closing time', () => {
    expect(openStatusLabel({ openNow: true, closesAt: '2027-01-10T00:00:00Z' }, now)).toEqual({
      text: 'فاتح · يقفل 2:00 ص',
      tone: 'open',
    })
    expect(openStatusLabel({ openNow: true, closesAt: '2027-01-10T10:30:00Z' }, now).text).toBe('فاتح · يقفل 12:30 م')
  })

  it('warns when closing within an hour', () => {
    const late = new Date('2027-01-09T23:30:00Z')
    expect(openStatusLabel({ openNow: true, closesAt: '2027-01-10T00:00:00Z' }, late)).toEqual({
      text: 'هيقفل بعد 30 دقيقة',
      tone: 'closingSoon',
    })
  })

  it('open around the clock', () => {
    expect(openStatusLabel({ openNow: true }, now)).toEqual({ text: 'فاتح 24 ساعة', tone: 'open' })
  })

  it('closed, opening later today', () => {
    const early = new Date('2027-01-10T01:00:00Z') // Sun 03:00 Cairo
    expect(openStatusLabel({ openNow: false, opensAt: '2027-01-10T07:00:00Z' }, early)).toEqual({
      text: 'مقفول · يفتح 9:00 ص',
      tone: 'closed',
    })
  })

  it('closed, opening on a later day adds the weekday', () => {
    const fri = new Date('2027-01-08T19:00:00Z') // Fri 21:00 Cairo
    expect(openStatusLabel({ openNow: false, opensAt: '2027-01-10T07:00:00Z' }, fri).text).toBe(
      'مقفول · يفتح الأحد 9:00 ص',
    )
  })

  it('uses Cairo calendar days, not UTC ones', () => {
    // 23:30 UTC Sat is already Sun 01:30 in Cairo, so opening 07:00 UTC Sun is the same day.
    const n = new Date('2027-01-09T23:30:00Z')
    expect(openStatusLabel({ openNow: false, opensAt: '2027-01-10T07:00:00Z' }, n).text).toBe('مقفول · يفتح 9:00 ص')
  })

  it('closed without a next opening', () => {
    expect(openStatusLabel({ openNow: false }, now)).toEqual({ text: 'مقفول', tone: 'closed' })
  })
})

describe('isNightInCairo', () => {
  it('covers 22:00-06:00 Cairo time', () => {
    expect(isNightInCairo(new Date('2027-01-09T20:00:00Z'))).toBe(true) // 22:00
    expect(isNightInCairo(new Date('2027-01-10T03:59:00Z'))).toBe(true) // 05:59
    expect(isNightInCairo(new Date('2027-01-10T04:00:00Z'))).toBe(false) // 06:00
    expect(isNightInCairo(new Date('2027-01-09T19:59:00Z'))).toBe(false) // 21:59
    expect(isNightInCairo(new Date('2027-01-09T22:00:00Z'))).toBe(true) // 00:00
  })
})

describe('relativeUpdateLabel', () => {
  const now = new Date('2027-03-15T10:00:00Z')
  it('says today, yesterday, days and months', () => {
    expect(relativeUpdateLabel('2027-03-15T01:00:00Z', now)).toBe('النهارده')
    expect(relativeUpdateLabel('2027-03-14T12:00:00Z', now)).toBe('امبارح')
    expect(relativeUpdateLabel('2027-03-10T12:00:00Z', now)).toBe('من 5 يوم')
    expect(relativeUpdateLabel('2027-01-10T12:00:00Z', now)).toBe('من 2 شهر')
  })
})

describe('statusHeadline', () => {
  const now = new Date('2026-12-05T10:00:00Z')
  it('open with a close time: headline + until-when caption', () => {
    const r = statusHeadline(
      { openNow: true, closesAt: '2026-12-05T20:00:00Z' },
      now,
    )
    expect(r.headline).toBe('فاتح دلوقتي')
    expect(r.caption).toMatch(/^يقفل /)
    expect(r.tone).toBe('open')
  })
  it('closed: headline مقفول and the opening time', () => {
    const r = statusHeadline(
      { openNow: false, opensAt: '2026-12-06T07:00:00Z' },
      now,
    )
    expect(r.headline).toBe('مقفول')
    expect(r.caption).toMatch(/^يفتح /)
  })
  it('no hours: unknown, nothing invented', () => {
    const r = statusHeadline(null, now)
    expect(r.tone).toBe('unknown')
    expect(r.caption).toBeNull()
  })
})

describe('keyAttribute', () => {
  const defs: AttributeDefinition[] = [
    {
      key: 'bread', type: 'CHOICE', labelAr: 'نوع العيش', labelEn: 'Bread', unit: null,
      options: [{ value: 'fino', labelAr: 'فينو', labelEn: 'Fino', keywords: [] }],
      filterable: true, showOnCard: true, sort: 1,
    },
    { key: 'parking', type: 'BOOL', labelAr: 'جراج', labelEn: 'Parking', unit: null, options: [], filterable: false, showOnCard: false, sort: 2 },
  ]
  const base = { district: 'وسط البلد', isOpen24Hours: false, hasDelivery: false }

  it('shows the showOnCard values, never the others', () => {
    expect(keyAttribute({ ...base, attributes: { bread: 'fino', parking: true } }, defs)).toBe('فينو')
  })

  it('adds 24 h first and delivery last, at most two', () => {
    expect(keyAttribute({ ...base, isOpen24Hours: true, hasDelivery: true, attributes: { bread: 'fino' } }, defs)).toBe('24 ساعة · فينو')
    expect(keyAttribute({ ...base, hasDelivery: true, attributes: { bread: 'fino' } }, defs)).toBe('فينو · بيوصّل')
  })

  it('falls back to the district; hides values that are not options', () => {
    expect(keyAttribute({ ...base, attributes: { bread: 'مش موجود' } }, defs)).toBe('وسط البلد')
    expect(keyAttribute({ ...base, attributes: null }, [])).toBe('وسط البلد')
  })
})

describe('distanceParts', () => {
  it('splits value and unit, and formatDistance is built on it', () => {
    const { distanceParts, formatDistance } = jest.requireActual('../format')
    expect(distanceParts(0.25)).toEqual({ value: '250', unit: 'م' })
    expect(distanceParts(1.24)).toEqual({ value: '1.2', unit: 'كم' })
    expect(formatDistance(12.4)).toBe('12 كم')
  })
})
