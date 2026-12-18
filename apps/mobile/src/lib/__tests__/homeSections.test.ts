import { closesText, filterHref, showNightCard } from '../homeSections'

describe('showNightCard', () => {
  it('shows from 22:00 to 05:59 Cairo when a pharmacy is open', () => {
    expect(showNightCard(1, new Date('2027-01-09T20:00:00Z'))).toBe(true) // 22:00
    expect(showNightCard(2, new Date('2027-01-10T03:59:00Z'))).toBe(true) // 05:59
  })

  it('hides by day', () => {
    expect(showNightCard(2, new Date('2027-01-09T19:59:00Z'))).toBe(false) // 21:59
    expect(showNightCard(2, new Date('2027-01-10T04:00:00Z'))).toBe(false) // 06:00
  })

  it('hides at night when no pharmacy is open', () => {
    expect(showNightCard(0, new Date('2027-01-10T00:00:00Z'))).toBe(false)
  })
})

describe('closesText', () => {
  const base = { isOpen24Hours: false }
  it('says 24 hours for a place open around the clock', () => {
    expect(closesText({ ...base, openStatus: { openNow: true } }, 'ar')).toBe('24 ساعة')
    expect(closesText({ ...base, openStatus: { openNow: true } }, 'en')).toBe('24 hours')
  })

  it('says when it closes', () => {
    const t = closesText({ ...base, openStatus: { openNow: true, closesAt: '2027-01-10T00:00:00Z' } }, 'en')
    expect(t).toBe('Closes 2:00 AM')
  })

  it('is empty when closed or unknown', () => {
    expect(closesText({ ...base, openStatus: { openNow: false } }, 'ar')).toBeNull()
    expect(closesText({ ...base, openStatus: null }, 'ar')).toBeNull()
  })
})

describe('filterHref', () => {
  it('passes the filter as a search param', () => {
    expect(filterHref('delivery')).toBe('/search?delivery=1')
  })
})
