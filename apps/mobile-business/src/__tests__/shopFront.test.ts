import { businessPalettes } from '@hawaleak/tokens'
import type { MyBusiness, OwnerPlace } from '@hawaleak/types'
import { THEMES } from '@/theme'
import { cairoWeekday, todayHours, hoursSummary, needsFor, photoCount, statusLine } from '@/lib/shopFront'

const place = (over: Record<string, unknown> = {}) =>
  ({
    id: 'p',
    name: 'P',
    nameAr: null,
    phone: '010',
    coverImage: 'c.jpg',
    images: [],
    hours: [{}],
    isOpen24Hours: false,
    landmark: 'x',
    landmarkAr: null,
    openStatus: { openNow: true },
    statusOverride: null,
    overrideUntil: null,
    ...over,
  }) as unknown as OwnerPlace
const business = (over: Record<string, unknown> = {}) =>
  ({ id: 'b', name: 'B', nameAr: null, status: 'ACTIVE', verification: 'VERIFIED', hiddenAt: null, ...over }) as unknown as MyBusiness['business']

describe('theme', () => {
  it('uses the Business palette, not Mada', () => {
    expect(THEMES.light.colors).toBe(businessPalettes.light)
    expect(THEMES.dark.colors).toBe(businessPalettes.dark)
    expect(THEMES.light.colors.brand).toBe('#1A5EE6')
  })
})

describe('needsFor', () => {
  it('is empty for a complete verified branch', () => {
    expect(needsFor(place(), business())).toEqual([])
  })
  it('only reports what the data shows is missing', () => {
    const keys = needsFor(place({ phone: null, coverImage: null, hours: [], landmark: null }), business()).map((n) => n.key)
    expect(keys).toEqual(['photos', 'phone', 'hours', 'landmark'])
  })
  it('an open-around-the-clock branch needs no hours', () => {
    expect(needsFor(place({ hours: [], isOpen24Hours: true }), business())).toEqual([])
  })
  it('reports the business state: pending, rejected, suspended, hidden', () => {
    expect(needsFor(place(), business({ verification: 'PENDING' })).map((n) => n.key)).toEqual(['pending'])
    expect(needsFor(place(), business({ verification: 'REJECTED' })).map((n) => n.key)).toEqual(['rejected'])
    expect(needsFor(place(), business({ status: 'SUSPENDED' })).map((n) => n.key)).toEqual(['suspended'])
    expect(needsFor(place(), business({ hiddenAt: '2026-01-01' })).map((n) => n.key)).toEqual(['hidden'])
  })
  it('an active override is a need; an ended one is not', () => {
    const future = new Date(Date.now() + 3_600_000).toISOString()
    const past = new Date(Date.now() - 3_600_000).toISOString()
    expect(needsFor(place({ statusOverride: 'CLOSED', overrideUntil: future }), business()).map((n) => n.key)).toEqual(['override'])
    expect(needsFor(place({ statusOverride: 'CLOSED', overrideUntil: past }), business())).toEqual([])
  })
})

describe('summaries', () => {
  it('counts each photo once', () => {
    expect(photoCount(place({ coverImage: 'a', images: ['a', 'b'] }))).toBe(2)
    expect(photoCount(place({ coverImage: null, images: [] }))).toBe(0)
  })
  it('hours line comes from the API times only', () => {
    expect(hoursSummary(place({ isOpen24Hours: true }))).toBe('مفتوح 24 ساعة')
    expect(hoursSummary(place({ hours: [], openStatus: null }))).toBe('مفيش مواعيد')
    expect(hoursSummary(place({ openStatus: { openNow: true, closesAt: '2026-12-16T20:00:00Z' } }))).toMatch(/^بيقفل /)
  })
  it('status line prefers an active override', () => {
    const future = new Date(Date.now() + 3_600_000).toISOString()
    expect(statusLine(place({ statusOverride: 'CLOSED', overrideUntil: future }))).toMatch(/^متسجل: مقفول لحد/)
  })
})

describe('todayHours', () => {
  const noon = new Date('2026-12-16T10:00:00Z')
  const wd = cairoWeekday(noon)
  it('shows today real hours', () => {
    expect(todayHours(place({ hours: [{ weekday: wd, opensMin: 600, closesMin: 1440 }] }), noon)).toBe('النهارده 10 ص - 12 ص')
  })
  it('closed today, 24h and none', () => {
    expect(todayHours(place({ hours: [{ weekday: (wd + 1) % 7, opensMin: 0, closesMin: 1440 }] }), noon)).toBe('مقفول النهارده')
    expect(todayHours(place({ hours: [{ weekday: wd, opensMin: 0, closesMin: 1440 }] }), noon)).toBe('مفتوح 24 ساعة')
    expect(todayHours(place({ hours: [] }), noon)).toBe('مفيش مواعيد')
  })
})
