import {
  DoctorTitle,
  Specialty,
  type DoctorPracticeInfo,
  type PublicDoctor,
} from '@hawaleak/types'
import type { Ionicons } from '@expo/vector-icons'
import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { doctorText } from '@/i18n/doctorText'
import { weekdayName } from '@/i18n/formatText'
import { cairoDay, cairoHour, cairoMinutes, cairoTimeLabel } from './format'
import { timeLabel } from './hoursForm'

type Icon = keyof typeof Ionicons.glyphMap

/** One literal icon per specialty, in grid order. */
const SPECIALTY_ICON: Record<Specialty, Icon> = {
  [Specialty.PEDIATRICS]: 'happy',
  [Specialty.DENTISTRY]: 'sparkles',
  [Specialty.INTERNAL]: 'body',
  [Specialty.OBGYN]: 'woman',
  [Specialty.OPHTHALMOLOGY]: 'eye',
  [Specialty.ENT]: 'ear',
  [Specialty.DERMATOLOGY]: 'hand-left',
  [Specialty.ORTHOPEDICS]: 'walk',
  [Specialty.CARDIOLOGY]: 'heart',
  [Specialty.NEUROLOGY]: 'pulse',
  [Specialty.PSYCHIATRY]: 'chatbubbles',
  [Specialty.UROLOGY]: 'water',
  [Specialty.SURGERY]: 'cut',
  [Specialty.CHEST]: 'fitness',
  [Specialty.GENERAL]: 'medkit',
}

/** Specialty labels (in the saved language, read on access) and one literal icon each. */
export const SPECIALTY_META = Object.fromEntries(
  (Object.keys(SPECIALTY_ICON) as Specialty[]).map((s) => [
    s,
    {
      icon: SPECIALTY_ICON[s],
      get label() {
        return doctorText().specialties[s]
      },
    },
  ]),
) as Record<Specialty, { readonly label: string; readonly icon: Icon }>

/** Grid order. */
export const SPECIALTIES = Object.keys(SPECIALTY_META) as Specialty[]

/** Title labels in the saved language, read on access. */
export const TITLE_LABEL = Object.defineProperties(
  {},
  Object.fromEntries(
    Object.values(DoctorTitle).map((d) => [d, { enumerable: true, get: () => doctorText().titles[d] }]),
  ),
) as Readonly<Record<DoctorTitle, string>>

export const TITLES = Object.keys(TITLE_LABEL) as DoctorTitle[]

export function isSpecialty(v: unknown): v is Specialty {
  return (
    typeof v === 'string' && (Object.values(Specialty) as string[]).includes(v)
  )
}

export const specialtyLabel = (s: Specialty, locale: LocaleCode = currentLocale()): string =>
  doctorText(locale).specialties[s] ?? s

/** A name that already carries a title: د. / دكتور / Dr. */
const HAS_PREFIX = /^(\u062f\.|\u062f\u0643\u062a\u0648\u0631|\u062f\s|dr\.?\s)/i

/** "د. أحمد سالم": Arabic name when there is one; no doubled prefix. */
export function doctorName(
  d: Pick<PublicDoctor, 'name' | 'nameAr'>,
  locale: LocaleCode = currentLocale(),
): string {
  const base = (d.nameAr || d.name).trim()
  return HAS_PREFIX.test(base) ? base : doctorText(locale).namePrefix({ name: base })
}

/** "5 م", "9:30 ص": whole hours drop the minutes. */
const compact = (min: number, locale: LocaleCode) => timeLabel(min, locale).replace(':00', '')

/** "5–9 م" when both ends share ص/م, else "9 ص–2 م". */
export function sessionRange(
  s: {
    opensMin: number
    closesMin: number
  },
  locale: LocaleCode = currentLocale(),
): string {
  const a = compact(s.opensMin, locale)
  const b = compact(s.closesMin, locale)
  const [aTime, aPeriod] = a.split(' ')
  const [, bPeriod] = b.split(' ')
  return aPeriod === bPeriod ? `${aTime}–${b}` : `${a}–${b}`
}

export type TodayTone = 'now' | 'today' | 'other' | 'unknown'

/**
 * The practice's one-line answer: seeing patients now, today's sessions,
 * the next session day, or "schedule not recorded". Cairo time throughout.
 */
export function todayLine(
  p: Pick<DoctorPracticeInfo, 'status' | 'today' | 'hours'>,
  now = new Date(),
  locale: LocaleCode = currentLocale(),
): { text: string; tone: TodayTone } {
  const t = doctorText(locale).today
  if (!p.status && p.hours.length === 0) {
    return { text: t.notRecorded, tone: 'unknown' }
  }
  if (p.status?.openNow) {
    return {
      text: p.status.closesAt
        ? t.nowUntil({ time: cairoTimeLabel(new Date(p.status.closesAt), locale).replace(':00', '') })
        : t.now,
      tone: 'now',
    }
  }
  if (p.today.length > 0) {
    return {
      text: t.today({ sessions: p.today.map((x) => sessionRange(x, locale)).join(t.sessionJoin) }),
      tone: 'today',
    }
  }
  if (p.status?.opensAt) {
    const opens = new Date(p.status.opensAt)
    const day = cairoDay(opens)
    const sameDay = day.key === cairoDay(now).key
    const time = cairoTimeLabel(opens, locale).replace(':00', '')
    return {
      text: t.next({ when: sameDay ? time : `${weekdayName(day.weekday, locale)} ${time}` }),
      tone: 'other',
    }
  }
  return { text: t.notToday, tone: 'other' }
}

/** "الكشف 200ج"; null when no fee is recorded (never invented). */
export function feeLabel(
  fee: number | null | undefined,
  locale: LocaleCode = currentLocale(),
): string | null {
  if (fee === null || fee === undefined) return null
  const t = doctorText(locale)
  return fee === 0 ? t.feeFree : t.fee({ fee })
}

/** "بيكشف النهارده" is on by default during the day (before 18:00 Cairo). */
export function todayDefaultOn(now = new Date()): boolean {
  return cairoHour(now) < 18
}

/** Home's doctors card window: 06:00-18:00 Cairo. */
export function isDoctorsCardHours(now = new Date()): boolean {
  const h = cairoHour(now)
  return h >= 6 && h < 18
}

/** The number to call: the doctor's booking line, else the clinic's. */
export function callNumber(
  p: Pick<DoctorPracticeInfo, 'bookingPhone' | 'place'>,
): string | null {
  return p.bookingPhone || p.place.phone || null
}

/**
 * The session to show a doctor by on "today": the practice that is open now
 * (its running session), else the earliest session today that has not
 * finished (past-midnight sessions count until they end), else null (the
 * doctor is done for today). `today` from the API also lists finished
 * sessions, so the first entry is not always the right one.
 */
export function nextSession(
  doctor: Pick<PublicDoctor, 'practices'>,
  now = new Date(),
): { practice: DoctorPracticeInfo; session: { opensMin: number; closesMin: number } | null; now: boolean } | null {
  const nowMin = cairoMinutes(now)
  const end = (s: { opensMin: number; closesMin: number }) => (s.closesMin <= s.opensMin ? s.closesMin + 1440 : s.closesMin)
  for (const practice of doctor.practices) {
    if (practice.status?.openNow) {
      const running = practice.today.find((s) => s.opensMin <= nowMin && end(s) > nowMin) ?? null
      return { practice, session: running, now: true }
    }
  }
  let best: { practice: DoctorPracticeInfo; session: { opensMin: number; closesMin: number } } | null = null
  for (const practice of doctor.practices) {
    for (const session of practice.today) {
      if (end(session) > nowMin && (!best || session.opensMin < best.session.opensMin)) best = { practice, session }
    }
  }
  return best ? { ...best, now: false } : null
}
