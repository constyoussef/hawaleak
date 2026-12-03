import {
  dayLabel,
  dayOptions,
  draftFromException,
  draftToException,
  emptyExceptionDraft,
  exceptionLabel,
  sortExceptions,
} from '../ownerHours'

describe('draftToException', () => {
  const base = emptyExceptionDraft('2026-12-03')
  it('maps a closed day with a trimmed label', () => {
    expect(draftToException({ ...base, label: '  عيد  ' })).toEqual({
      startsOn: '2026-12-03',
      endsOn: '2026-12-03',
      closed: true,
      label: 'عيد',
    })
  })
  it('maps special hours and drops an empty label', () => {
    expect(draftToException({ ...base, closed: false, opens: 600, closes: 1080, endsOn: '2026-12-05' })).toEqual({
      startsOn: '2026-12-03',
      endsOn: '2026-12-05',
      closed: false,
      opensMin: 600,
      closesMin: 1080,
      label: null,
    })
  })
  it('rejects bad ranges and equal times', () => {
    expect(typeof draftToException({ ...base, endsOn: '2026-12-01' })).toBe('string')
    expect(typeof draftToException({ ...base, closed: false, opens: 600, closes: 600 })).toBe('string')
    expect(typeof draftToException({ ...base, startsOn: '' })).toBe('string')
  })
})

describe('round trip and display', () => {
  it('draftFromException inverts draftToException', () => {
    const e = { startsOn: '2026-03-01', endsOn: '2026-03-30', closed: false, opensMin: 540, closesMin: 900, label: 'رمضان' }
    expect(draftToException(draftFromException(e))).toEqual(e)
  })
  it('labels days and exceptions', () => {
    expect(dayLabel('2026-12-03')).toBe('الخميس 3/12')
    expect(exceptionLabel({ startsOn: '2026-12-03', endsOn: '2026-12-03', closed: true, label: 'عيد' })).toBe(
      'عيد · الخميس 3/12 · مقفول',
    )
  })
  it('lists consecutive days across a month end', () => {
    expect(dayOptions('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
  })
  it('sorts by start date without mutating', () => {
    const a = { startsOn: '2026-05-01', endsOn: '2026-05-01', closed: true }
    const b = { startsOn: '2026-01-01', endsOn: '2026-01-02', closed: true }
    const input = [a, b]
    expect(sortExceptions(input)).toEqual([b, a])
    expect(input[0]).toBe(a)
  })
})
