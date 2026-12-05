import { PlaceType, type OpenStatus } from '@hawaleak/types'

/**
 * Display strings the client builds from API data (the server returns data
 * only). Arabic, following the app's current convention — mobile i18n is
 * not set up yet.
 */

/** 0.25 → "250 م", 1.24 → "1.2 كم". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} م`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} كم`
}

const CROWD_LABELS: Record<'LOW' | 'MODERATE' | 'HIGH', string> = {
  LOW: 'هادئ الآن',
  MODERATE: 'ازدحام متوسط',
  HIGH: 'مزدحم جداً',
}

export function crowdLabel(status: 'LOW' | 'MODERATE' | 'HIGH'): string {
  return CROWD_LABELS[status] ?? CROWD_LABELS.LOW
}

const TYPE_LABELS: Record<PlaceType, string> = {
  [PlaceType.RESTAURANT]: 'مطعم',
  [PlaceType.CAFE]: 'كافيه',
  [PlaceType.PHARMACY]: 'صيدلية',
  [PlaceType.CLINIC]: 'عيادة',
  [PlaceType.BARBERSHOP]: 'صالون',
  [PlaceType.GYM]: 'جيم',
}

export function placeTypeLabel(type: PlaceType): string {
  return TYPE_LABELS[type] ?? type
}

/** Arabic name when available, else the default name. */
export function displayName(place: {
  name: string
  nameAr: string | null
}): string {
  return place.nameAr || place.name
}

// ── Open status (Cairo time, never the device time zone) ─────────────────

const CAIRO = 'Africa/Cairo'
export const AR_WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
]
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const timeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})
const dateFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
})
const hourFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO,
  hour: 'numeric',
  hourCycle: 'h23',
})

/** "2:00 ص" for an instant, in Cairo time. */
export function cairoTimeLabel(date: Date): string {
  const parts = timeFmt.formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const period = get('dayPeriod').toUpperCase() === 'PM' ? 'م' : 'ص'
  return `${get('hour')}:${get('minute')} ${period}`
}

/** Calendar day (YYYY-MM-DD) and weekday (0 = Sunday) of an instant, in Cairo. */
export function cairoDay(date: Date): { key: string; weekday: number } {
  const parts = dateFmt.formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return {
    key: `${get('year')}-${get('month')}-${get('day')}`,
    weekday: EN_WEEKDAYS.indexOf(get('weekday')),
  }
}

/** Hour of day (0-23) in Cairo. */
export function cairoHour(date: Date): number {
  const h = Number(
    hourFmt.formatToParts(date).find((p) => p.type === 'hour')?.value ?? 0,
  )
  return h === 24 ? 0 : h
}

/** 22:00–06:00 in Cairo: the "on duty tonight" window. */
export function isNightInCairo(now = new Date()): boolean {
  const h = cairoHour(now)
  return h >= 22 || h < 6
}

export type OpenTone = 'open' | 'closingSoon' | 'closed' | 'unknown'

/** The answer first: "فاتح · يقفل 2:00 ص", "مقفول · يفتح الأحد 9:00 ص". */
export function openStatusLabel(
  status: OpenStatus | null | undefined,
  now = new Date(),
): { text: string; tone: OpenTone } {
  if (!status) return { text: 'المواعيد غير متاحة', tone: 'unknown' }

  if (status.openNow) {
    if (!status.closesAt) return { text: 'فاتح 24 ساعة', tone: 'open' }
    const closes = new Date(status.closesAt)
    const minutes = Math.ceil((closes.getTime() - now.getTime()) / 60_000)
    if (minutes > 0 && minutes <= 60)
      return { text: `هيقفل بعد ${minutes} دقيقة`, tone: 'closingSoon' }
    return { text: `فاتح · يقفل ${cairoTimeLabel(closes)}`, tone: 'open' }
  }

  if (!status.opensAt) return { text: 'مقفول', tone: 'closed' }
  const opens = new Date(status.opensAt)
  const opensDay = cairoDay(opens)
  const sameDay = opensDay.key === cairoDay(now).key
  const when = sameDay
    ? cairoTimeLabel(opens)
    : `${AR_WEEKDAYS[opensDay.weekday]} ${cairoTimeLabel(opens)}`
  return { text: `مقفول · يفتح ${when}`, tone: 'closed' }
}

/** Type-specific columns aren't in `PublicPlace`; read them defensively. */
export function extraField<T = unknown>(
  place: object,
  key: string,
): T | undefined {
  const v = (place as Record<string, unknown>)[key]
  return v === null || v === undefined || v === '' ? undefined : (v as T)
}

/** The one attribute that matters per type (card meta line). */
export function keyAttribute(place: {
  type: PlaceType
  district: string | null
  isOpen24Hours: boolean
  hasDelivery: boolean
}): string | null {
  if (place.type === PlaceType.PHARMACY) {
    return place.isOpen24Hours ? '24 ساعة' : place.hasDelivery ? 'بيوصّل' : null
  }
  if (place.type === PlaceType.RESTAURANT) {
    const cuisine = extraField<string>(place, 'cuisineType')
    return (
      [cuisine, place.hasDelivery ? 'بيوصّل' : null]
        .filter(Boolean)
        .join(' · ') || null
    )
  }
  return place.district
}

/** "آخر تحديث" phrase: النهارده / امبارح / من N يوم / من N شهر (Cairo calendar days). */
export function relativeUpdateLabel(iso: string, now = new Date()): string {
  const toDay = (key: string) => {
    const [y, m, d] = key.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const days = Math.max(
    0,
    toDay(cairoDay(now).key) - toDay(cairoDay(new Date(iso)).key),
  )
  if (days === 0) return 'النهارده'
  if (days === 1) return 'امبارح'
  if (days < 30) return `من ${days} يوم`
  return `من ${Math.floor(days / 30)} شهر`
}

/**
 * The profile's status block: a short answer ("فاتح دلوقتي") and, when we
 * know it, the "until when" caption ("يقفل 2:00 ص"). Same data as
 * `openStatusLabel`, split in two lines; nothing is invented.
 */
export function statusHeadline(
  status: OpenStatus | null | undefined,
  now = new Date(),
): { headline: string; caption: string | null; tone: OpenTone } {
  const { text, tone } = openStatusLabel(status, now)
  const [first, ...rest] = text.split(' · ')
  const after = rest.length > 0 ? rest.join(' · ') : null
  switch (tone) {
    case 'open':
      return {
        headline: 'فاتح دلوقتي',
        caption: after ?? (first === 'فاتح 24 ساعة' ? '24 ساعة' : null),
        tone,
      }
    case 'closingSoon':
      return { headline: 'فاتح دلوقتي', caption: text, tone }
    case 'closed':
      return { headline: 'مقفول', caption: after, tone }
    default:
      return { headline: text, caption: null, tone }
  }
}
