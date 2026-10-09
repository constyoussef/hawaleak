import { DEFAULT_HOURS, fromWeekly, pastMidnight, timeLabel, toWeekly, type HoursForm } from '../hoursForm'

const h = (hh: number, mm = 0) => hh * 60 + mm

describe('toWeekly', () => {
  it('always open → 7 full days', () => {
    const rows = toWeekly({ mode: 'always' })
    expect(rows).toHaveLength(7)
    expect(rows.every((r) => r.opensMin === 0 && r.closesMin === 1440)).toBe(true)
  })

  it('same hours with Friday off → 6 rows, none on Friday (5)', () => {
    const rows = toWeekly({ mode: 'same', interval: { opens: h(9), closes: h(2) }, closedDays: [5] })
    expect(rows).toHaveLength(6)
    expect(rows.find((r) => r.weekday === 5)).toBeUndefined()
    expect(rows[0]).toMatchObject({ opensMin: h(9), closesMin: h(2) })
  })

  it('per day keeps only open days', () => {
    const form: HoursForm = { mode: 'perDay', days: { 6: { opens: h(10), closes: h(22) }, 0: null, 1: { opens: h(9), closes: h(17) }, 2: null, 3: null, 4: null, 5: null } }
    expect(toWeekly(form)).toEqual([
      { weekday: 1, opensMin: h(9), closesMin: h(17) },
      { weekday: 6, opensMin: h(10), closesMin: h(22) },
    ])
  })
})

describe('fromWeekly round-trips to the simplest editor state', () => {
  it.each<[string, HoursForm]>([
    ['always', { mode: 'always' }],
    ['same with a day off', { mode: 'same', interval: { opens: h(18), closes: h(3) }, closedDays: [5] }],
    ['per day', { mode: 'perDay', days: { 6: { opens: h(10), closes: h(22) }, 0: { opens: h(9), closes: h(17) }, 1: null, 2: null, 3: null, 4: null, 5: null } }],
  ])('%s', (_name, form) => {
    expect(fromWeekly(toWeekly(form))).toEqual(form)
  })

  it('no rows → the default preset', () => {
    expect(fromWeekly([])).toEqual(DEFAULT_HOURS)
  })
})

describe('labels', () => {
  it('formats 12-hour Arabic times', () => {
    expect(timeLabel(h(9))).toBe('9:00 ص')
    expect(timeLabel(h(21, 30))).toBe('9:30 م')
    expect(timeLabel(0)).toBe('12:00 ص')
    expect(timeLabel(1440)).toBe('12:00 ص')
    expect(timeLabel(h(12))).toBe('12:00 م')
  })

  it('detects past-midnight closing, but not a full day', () => {
    expect(pastMidnight({ opens: h(18), closes: h(2) })).toBe(true)
    expect(pastMidnight({ opens: h(9), closes: h(17) })).toBe(false)
    expect(pastMidnight({ opens: 0, closes: 1440 })).toBe(false)
  })
})
