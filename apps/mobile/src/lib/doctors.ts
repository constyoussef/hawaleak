import {
  DoctorTitle,
  Specialty,
  type DoctorPracticeInfo,
  type PublicDoctor,
} from '@hawaleak/types'
import type { Ionicons } from '@expo/vector-icons'
import { AR_WEEKDAYS, cairoDay, cairoHour, cairoMinutes, cairoTimeLabel } from './format'
import { timeLabel } from './hoursForm'

type Icon = keyof typeof Ionicons.glyphMap

/** Specialty labels (Egyptian Arabic) and one literal icon each. */
export const SPECIALTY_META: Record<Specialty, { label: string; icon: Icon }> =
  {
    [Specialty.PEDIATRICS]: { label: 'أطفال', icon: 'happy' },
    [Specialty.DENTISTRY]: { label: 'أسنان', icon: 'sparkles' },
    [Specialty.INTERNAL]: { label: 'باطنة', icon: 'body' },
    [Specialty.OBGYN]: { label: 'نسا وتوليد', icon: 'woman' },
    [Specialty.OPHTHALMOLOGY]: { label: 'عيون', icon: 'eye' },
    [Specialty.ENT]: { label: 'أنف وأذن', icon: 'ear' },
    [Specialty.DERMATOLOGY]: { label: 'جلدية', icon: 'hand-left' },
    [Specialty.ORTHOPEDICS]: { label: 'عظام', icon: 'walk' },
    [Specialty.CARDIOLOGY]: { label: 'قلب', icon: 'heart' },
    [Specialty.NEUROLOGY]: { label: 'مخ وأعصاب', icon: 'pulse' },
    [Specialty.PSYCHIATRY]: { label: 'نفسية', icon: 'chatbubbles' },
    [Specialty.UROLOGY]: { label: 'مسالك', icon: 'water' },
    [Specialty.SURGERY]: { label: 'جراحة', icon: 'cut' },
    [Specialty.CHEST]: { label: 'صدر', icon: 'fitness' },
    [Specialty.GENERAL]: { label: 'ممارس عام', icon: 'medkit' },
  }

/** Grid order. */
export const SPECIALTIES = Object.keys(SPECIALTY_META) as Specialty[]

export const TITLE_LABEL: Record<DoctorTitle, string> = {
  [DoctorTitle.DOCTOR]: 'دكتور',
  [DoctorTitle.PROFESSOR]: 'أستاذ دكتور',
  [DoctorTitle.CONSULTANT]: 'استشاري',
  [DoctorTitle.SPECIALIST]: 'أخصائي',
}

export const TITLES = Object.keys(TITLE_LABEL) as DoctorTitle[]

export function isSpecialty(v: unknown): v is Specialty {
  return (
    typeof v === 'string' && (Object.values(Specialty) as string[]).includes(v)
  )
}

export const specialtyLabel = (s: Specialty): string =>
  SPECIALTY_META[s]?.label ?? s

/** "د. أحمد سالم": Arabic name when there is one; no doubled prefix. */
export function doctorName(d: Pick<PublicDoctor, 'name' | 'nameAr'>): string {
  const base = (d.nameAr || d.name).trim()
  return /^(د\.|دكتور|د\s)/.test(base) ? base : `د. ${base}`
}

/** "5 م", "9:30 ص": whole hours drop the minutes. */
const compact = (min: number) => timeLabel(min).replace(':00', '')

/** "5–9 م" when both ends share ص/م, else "9 ص–2 م". */
export function sessionRange(s: {
  opensMin: number
  closesMin: number
}): string {
  const a = compact(s.opensMin)
  const b = compact(s.closesMin)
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
): { text: string; tone: TodayTone } {
  if (!p.status && p.hours.length === 0) {
    return { text: 'المواعيد مش متسجلة', tone: 'unknown' }
  }
  if (p.status?.openNow) {
    return {
      text: p.status.closesAt
        ? `بيكشف دلوقتي · لحد ${cairoTimeLabel(new Date(p.status.closesAt)).replace(':00', '')}`
        : 'بيكشف دلوقتي',
      tone: 'now',
    }
  }
  if (p.today.length > 0) {
    return {
      text: `بيكشف النهارده ${p.today.map(sessionRange).join('، ')}`,
      tone: 'today',
    }
  }
  if (p.status?.opensAt) {
    const opens = new Date(p.status.opensAt)
    const day = cairoDay(opens)
    const sameDay = day.key === cairoDay(now).key
    const when = cairoTimeLabel(opens).replace(':00', '')
    return {
      text: `بيكشف ${sameDay ? '' : `${AR_WEEKDAYS[day.weekday]} `}${when}`,
      tone: 'other',
    }
  }
  return { text: 'مش بيكشف النهارده', tone: 'other' }
}

/** "الكشف 200ج"; null when no fee is recorded (never invented). */
export function feeLabel(fee: number | null | undefined): string | null {
  if (fee === null || fee === undefined) return null
  return fee === 0 ? 'الكشف مجاني' : `الكشف ${fee}ج`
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
