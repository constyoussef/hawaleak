import type {
  AttributeDefinition,
  OpenStatus,
  PlaceAttributes,
} from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { formatText, weekdayName } from '@/i18n/formatText'
import { currentLocale } from '@/i18n/current'
import { attributeChips } from './categories'

/**
 * Display strings the client builds from API data (the server returns data
 * only), in the saved language unless a `locale` is passed. The words
 * live in `@/i18n/formatText`.
 */

/** 0.25 → { value: "250", unit: "م" }, 1.24 → { value: "1.2", unit: "كم" }. */
export function distanceParts(
  km: number,
  locale: LocaleCode = currentLocale(),
): { value: string; unit: string } {
  const t = formatText(locale)
  if (km < 1)
    return {
      value: String(Math.max(10, Math.round((km * 1000) / 10) * 10)),
      unit: t.meters,
    }
  return { value: km < 10 ? km.toFixed(1) : String(Math.round(km)), unit: t.km }
}

/** 0.25 → "250 م", 1.24 → "1.2 كم". */
export function formatDistance(
  km: number,
  locale: LocaleCode = currentLocale(),
): string {
  const { value, unit } = distanceParts(km, locale)
  return `${value} ${unit}`
}

export function crowdLabel(
  status: 'LOW' | 'MODERATE' | 'HIGH',
  locale: LocaleCode = currentLocale(),
): string {
  const labels = formatText(locale).crowd
  return labels[status] ?? labels.LOW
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
/** Arabic weekday names, 0 = Sunday (prefer `weekdayName(day, locale)`). */
export const AR_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6].map((d) =>
  weekdayName(d, 'ar'),
)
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
const timeFmt24 = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO,
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
})
const hourFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO,
  hour: 'numeric',
  hourCycle: 'h23',
})

/** "2:00 ص" / "2:00 AM" for an instant, in Cairo time. */
export function cairoTimeLabel(
  date: Date,
  locale: LocaleCode = currentLocale(),
): string {
  const parts = timeFmt.formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const t = formatText(locale)
  const period = get('dayPeriod').toUpperCase() === 'PM' ? t.pm : t.am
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

/** Minutes since local midnight in Cairo. */
export function cairoMinutes(date: Date): number {
  const parts = timeFmt24.formatToParts(date)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return (get('hour') % 24) * 60 + get('minute')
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
  locale: LocaleCode = currentLocale(),
): { text: string; tone: OpenTone } {
  return openStatusParts(status, now, locale).label
}

/** Status text plus its two halves ("فاتح" / "يقفل 2:00 ص"), so callers never split strings. */
function openStatusParts(
  status: OpenStatus | null | undefined,
  now: Date,
  locale: LocaleCode,
): { label: { text: string; tone: OpenTone }; after: string | null } {
  const t = formatText(locale)
  const o = t.open
  const joined = (head: string, after: string) => ({
    text: `${head}${t.separator}${after}`,
    after,
  })
  if (!status)
    return { label: { text: o.unknown, tone: 'unknown' }, after: null }

  if (status.openNow) {
    if (!status.closesAt)
      return { label: { text: o.allDay, tone: 'open' }, after: t.hours24 }
    const closes = new Date(status.closesAt)
    const minutes = Math.ceil((closes.getTime() - now.getTime()) / 60_000)
    if (minutes > 0 && minutes <= 60) {
      const text = o.closingIn({ minutes })
      return { label: { text, tone: 'closingSoon' }, after: text }
    }
    const { text, after } = joined(
      o.openWord,
      o.closes({ time: cairoTimeLabel(closes, locale) }),
    )
    return { label: { text, tone: 'open' }, after }
  }

  if (!status.opensAt)
    return { label: { text: o.closedWord, tone: 'closed' }, after: null }
  const opens = new Date(status.opensAt)
  const opensDay = cairoDay(opens)
  const sameDay = opensDay.key === cairoDay(now).key
  const when = sameDay
    ? cairoTimeLabel(opens, locale)
    : `${weekdayName(opensDay.weekday, locale)} ${cairoTimeLabel(opens, locale)}`
  const { text, after } = joined(o.closedWord, o.opens({ when }))
  return { label: { text, tone: 'closed' }, after }
}

/**
 * The card's meta line after the distance: "24 ساعة", the category's
 * `showOnCard` values, "بيوصّل" (at most two), else the district.
 */
export function keyAttribute(
  place: {
    district: string | null
    isOpen24Hours: boolean
    hasDelivery: boolean
    attributes?: PlaceAttributes | null
  },
  definitions: AttributeDefinition[],
  locale: LocaleCode = currentLocale(),
  options: { skip24h?: boolean } = {},
): string | null {
  const t = formatText(locale)
  const parts = [
    place.isOpen24Hours && !options.skip24h ? t.hours24 : null,
    ...attributeChips(definitions, place.attributes, { onlyCard: true }),
    place.hasDelivery ? t.delivers : null,
  ].filter((p): p is string => !!p)
  return parts.length > 0 ? parts.slice(0, 2).join(t.separator) : place.district
}

/** True when the status line already says the place is open all day (so a "24 hours" chip would repeat it). */
export function statusSaysOpen24h(place: {
  isOpen24Hours: boolean
  openStatus?: OpenStatus | null
}): boolean {
  return place.isOpen24Hours && !!place.openStatus?.openNow && !place.openStatus.closesAt
}

/** "آخر تحديث" phrase: النهارده / امبارح / من N يوم / من N شهر (Cairo calendar days). */
export function relativeUpdateLabel(
  iso: string,
  now = new Date(),
  locale: LocaleCode = currentLocale(),
): string {
  const t = formatText(locale).updated
  const toDay = (key: string) => {
    const [y, m, d] = key.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const days = Math.max(
    0,
    toDay(cairoDay(now).key) - toDay(cairoDay(new Date(iso)).key),
  )
  if (days === 0) return t.today
  if (days === 1) return t.yesterday
  if (days < 30) return t.daysAgo({ count: days })
  return t.monthsAgo({ count: Math.floor(days / 30) })
}

/**
 * The profile's status block: a short answer ("فاتح دلوقتي") and, when we
 * know it, the "until when" caption ("يقفل 2:00 ص"). Same data as
 * `openStatusLabel`, split in two lines; nothing is invented.
 */
export function statusHeadline(
  status: OpenStatus | null | undefined,
  now = new Date(),
  locale: LocaleCode = currentLocale(),
): { headline: string; caption: string | null; tone: OpenTone } {
  const { label, after } = openStatusParts(status, now, locale)
  const { text, tone } = label
  const o = formatText(locale).open
  switch (tone) {
    case 'open':
      return { headline: o.openNow, caption: after, tone }
    case 'closingSoon':
      return { headline: o.openNow, caption: after, tone }
    case 'closed':
      return { headline: o.closedWord, caption: after, tone }
    default:
      return { headline: text, caption: null, tone }
  }
}
