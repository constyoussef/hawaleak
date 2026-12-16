import { cairoWallClock, formatDate, formatNumber, formatTime, resetFormatterCache } from './format'
import { directionOf, isLocaleCode, LOCALES, syncDirection } from './locales'

describe('locales', () => {
  it('has direction and Western-digit Gregorian Intl tags', () => {
    expect(directionOf('ar')).toBe('rtl')
    expect(directionOf('en')).toBe('ltr')
    for (const info of Object.values(LOCALES)) {
      expect(info.intl).toContain('-u-ca-gregory-nu-latn')
      expect(new Intl.NumberFormat(info.intl).format(1234.5)).toMatch(/^1[,.]?234\.5$/)
    }
    expect(isLocaleCode('ar')).toBe(true)
    expect(isLocaleCode('fr')).toBe(false)
    expect(isLocaleCode('toString')).toBe(false)
  })

  it('syncDirection stores the direction and reports a needed reload', () => {
    const calls: string[] = []
    const manager = {
      isRTL: true,
      allowRTL: (v: boolean) => calls.push(`allow:${v}`),
      forceRTL: (v: boolean) => calls.push(`force:${v}`),
    }
    expect(syncDirection(manager, 'ar').needsReload).toBe(false)
    expect(syncDirection(manager, 'en').needsReload).toBe(true)
    expect(calls).toEqual(['allow:true', 'force:true', 'allow:false', 'force:false'])
  })
})

describe('formatNumber', () => {
  it.each([
    [0, {}, '0'],
    [1234567, {}, '1,234,567'],
    [1234.5, {}, '1,234.5'],
    [0.1 + 0.2, { maximumFractionDigits: 2 }, '0.3'],
    [1.005, { maximumFractionDigits: 2 }, '1.01'],
    [2, { minimumFractionDigits: 2 }, '2.00'],
    [-1500, {}, '-1,500'],
    [-0.0001, { maximumFractionDigits: 2 }, '0'],
    [1234, { useGrouping: false }, '1234'],
    [1.2345678, {}, '1.235'],
    [999.9996, { maximumFractionDigits: 3 }, '1,000'],
  ])('%s %j -> %s', (value, options, expected) => {
    expect(formatNumber(value, options)).toBe(expected)
  })

  it('matches Intl.NumberFormat en-US where Node has it', () => {
    for (const v of [0, 5, 12.3456, 1234.5, 98765.4321, -42.1]) {
      expect(formatNumber(v)).toBe(new Intl.NumberFormat('en-US').format(v))
    }
  })
})

// 2026-12-15 13:30 UTC = 15:30 in Cairo (UTC+2, winter)
const WINTER = new Date(Date.UTC(2026, 11, 15, 13, 30))
// 2026-07-01 21:30 UTC = 2026-07-02 00:30 in Cairo (UTC+3, summer time)
const SUMMER = new Date(Date.UTC(2026, 6, 1, 21, 30))

describe('dates in Cairo time', () => {
  it('formats Arabic and English', () => {
    expect(formatDate('ar', WINTER)).toBe('15 ديسمبر 2026')
    expect(formatDate('en', WINTER)).toBe('15 Dec 2026')
    expect(formatDate('ar', WINTER, 'long')).toBe('الثلاثاء 15 ديسمبر 2026')
    expect(formatDate('en', WINTER, 'long')).toBe('Tue, 15 December 2026')
    expect(formatTime('ar', WINTER)).toBe('3:30 م')
    expect(formatTime('en', WINTER)).toBe('3:30 PM')
  })

  it('uses Cairo, not the device zone, across midnight and DST', () => {
    expect(formatDate('en', SUMMER)).toBe('2 Jul 2026')
    expect(formatTime('ar', SUMMER)).toBe('12:30 ص')
    expect(formatTime('en', new Date(Date.UTC(2026, 11, 15, 10, 0)))).toBe('12:00 PM')
  })

  describe('without Intl.DateTimeFormat (fallback arithmetic)', () => {
    const original = Intl.DateTimeFormat
    beforeEach(() => {
      resetFormatterCache()
      ;(Intl as { DateTimeFormat: unknown }).DateTimeFormat = function broken() {
        throw new RangeError('Incorrect locale information provided')
      }
    })
    afterEach(() => {
      ;(Intl as { DateTimeFormat: unknown }).DateTimeFormat = original
      resetFormatterCache()
    })

    it('gives the same answers, including the DST edge', () => {
      expect(formatDate('en', WINTER)).toBe('15 Dec 2026')
      expect(formatTime('ar', WINTER)).toBe('3:30 م')
      expect(formatDate('en', SUMMER)).toBe('2 Jul 2026')
      expect(formatTime('ar', SUMMER)).toBe('12:30 ص')
    })
  })

  it('fallback matches Intl for a year of hourly instants', () => {
    resetFormatterCache()
    const real = (d: Date) => cairoWallClock(d)
    // Compute the fallback by disabling Intl once.
    const original = Intl.DateTimeFormat
    const expected = []
    const start = Date.UTC(2026, 0, 1)
    for (let h = 0; h < 24 * 365; h += 5) expected.push(real(new Date(start + h * 3600_000)))
    ;(Intl as { DateTimeFormat: unknown }).DateTimeFormat = function broken() {
      throw new RangeError('x')
    }
    resetFormatterCache()
    try {
      let i = 0
      for (let h = 0; h < 24 * 365; h += 5) {
        expect(cairoWallClock(new Date(start + h * 3600_000))).toEqual(expected[i++])
      }
    } finally {
      ;(Intl as { DateTimeFormat: unknown }).DateTimeFormat = original
      resetFormatterCache()
    }
  })
})
