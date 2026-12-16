import { DoctorTitle, Specialty } from '@hawaleak/types'
import {
  SPECIALTIES,
  SPECIALTY_META,
  callNumber,
  doctorName,
  feeLabel,
  isDoctorsCardHours,
  sessionRange,
  todayDefaultOn,
  todayLine,
} from '../doctors'

// Thursday 2026-12-03 12:00 Cairo (UTC+2 in winter).
const NOW = new Date('2026-12-03T10:00:00Z')
const base = { hours: [{ weekday: 4, opensMin: 1020, closesMin: 1260 }] }

describe('specialties', () => {
  it('has a label and icon for every specialty', () => {
    expect(SPECIALTIES).toHaveLength(Object.values(Specialty).length)
    expect(SPECIALTY_META.PEDIATRICS.label).toBe('أطفال')
    expect(SPECIALTY_META.GENERAL.label).toBe('ممارس عام')
  })
})

describe('doctorName', () => {
  it('prefers the Arabic name and prefixes د.', () => {
    expect(doctorName({ name: 'Ahmed Salem', nameAr: 'أحمد سالم' })).toBe('د. أحمد سالم')
    expect(doctorName({ name: 'Ahmed Salem', nameAr: null })).toBe('د. Ahmed Salem')
  })
  it('does not double the prefix', () => {
    expect(doctorName({ name: 'x', nameAr: 'د. أحمد' })).toBe('د. أحمد')
    expect(doctorName({ name: 'x', nameAr: 'دكتور أحمد' })).toBe('دكتور أحمد')
  })
  it('title labels exist', () => {
    expect(Object.values(DoctorTitle)).toHaveLength(4)
  })
})

describe('sessionRange', () => {
  it('shares the period when both ends match', () => {
    expect(sessionRange({ opensMin: 1020, closesMin: 1260 })).toBe('5–9 م')
  })
  it('shows both periods when they differ, and keeps minutes', () => {
    expect(sessionRange({ opensMin: 540, closesMin: 840 })).toBe('9 ص–2 م')
    expect(sessionRange({ opensMin: 1050, closesMin: 1260 })).toBe('5:30–9 م')
  })
})

describe('todayLine', () => {
  it('seeing patients now, until the session ends', () => {
    const r = todayLine(
      { ...base, today: [{ opensMin: 1020, closesMin: 1260 }], status: { openNow: true, closesAt: '2026-12-03T19:00:00Z' } },
      NOW,
    )
    expect(r).toEqual({ text: 'بيكشف دلوقتي · لحد 9 م', tone: 'now' })
  })
  it('later today lists every session', () => {
    const r = todayLine(
      {
        ...base,
        today: [
          { opensMin: 600, closesMin: 720 },
          { opensMin: 1020, closesMin: 1260 },
        ],
        status: { openNow: false, opensAt: '2026-12-03T15:00:00Z' },
      },
      NOW,
    )
    expect(r).toEqual({ text: 'بيكشف النهارده 10 ص–12 م، 5–9 م', tone: 'today' })
  })
  it('next session day when none today', () => {
    const r = todayLine(
      { ...base, today: [], status: { openNow: false, opensAt: '2026-12-06T15:00:00Z' } },
      NOW,
    )
    expect(r).toEqual({ text: 'بيكشف الأحد 5 م', tone: 'other' })
  })
  it('no hours recorded', () => {
    expect(todayLine({ hours: [], today: [], status: null }, NOW)).toEqual({
      text: 'المواعيد مش متسجلة',
      tone: 'unknown',
    })
  })
})

describe('feeLabel', () => {
  it('formats whole EGP and hides a missing fee', () => {
    expect(feeLabel(200)).toBe('الكشف 200ج')
    expect(feeLabel(null)).toBeNull()
    expect(feeLabel(0)).toBe('الكشف مجاني')
  })
})

describe('Cairo day windows', () => {
  it('today chip default is on before 18:00 Cairo', () => {
    expect(todayDefaultOn(new Date('2026-12-03T13:59:00Z'))).toBe(true)
    expect(todayDefaultOn(new Date('2026-12-03T16:00:00Z'))).toBe(false)
  })
  it('home card runs 06:00-18:00 Cairo', () => {
    expect(isDoctorsCardHours(new Date('2026-12-03T03:59:00Z'))).toBe(false)
    expect(isDoctorsCardHours(new Date('2026-12-03T04:00:00Z'))).toBe(true)
    expect(isDoctorsCardHours(new Date('2026-12-03T16:00:00Z'))).toBe(false)
  })
})

describe('callNumber', () => {
  it('prefers the booking phone, then the clinic phone, else none', () => {
    const place = (phone: string | null) => ({ phone }) as never
    expect(callNumber({ bookingPhone: '012', place: place('013') })).toBe('012')
    expect(callNumber({ bookingPhone: null, place: place('013') })).toBe('013')
    expect(callNumber({ bookingPhone: null, place: place(null) })).toBeNull()
  })
})

describe('nextSession', () => {
  const sess = (a: number, b: number) => ({ opensMin: a, closesMin: b })
  const practice = (today: { opensMin: number; closesMin: number }[], openNow = false) =>
    ({ id: 'x', status: { openNow }, today, hours: [], place: {} }) as never
  // 2026-12-16 is winter: Cairo is UTC+2.
  const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 16, h - 2, m))
  const { nextSession } = jest.requireActual('../doctors')

  it('skips a finished morning session and shows the evening one', () => {
    const d = { practices: [practice([sess(600, 780), sess(1080, 1260)])] }
    expect(nextSession(d, at(17))?.session).toEqual(sess(1080, 1260))
  })
  it('a doctor who is done for today is left out', () => {
    expect(nextSession({ practices: [practice([sess(600, 780)])] }, at(17))).toBeNull()
  })
  it('an open practice wins, even when it is the second one', () => {
    const d = { practices: [practice([sess(1080, 1260)]), practice([sess(960, 1100)], true)] }
    const r = nextSession(d, at(17))
    expect(r?.now).toBe(true)
    expect(r?.session).toEqual(sess(960, 1100))
  })
  it('a session past midnight is still on at 00:30', () => {
    expect(nextSession({ practices: [practice([sess(1200, 60)])] }, at(0, 30))?.session).toEqual(sess(1200, 60))
  })
})
