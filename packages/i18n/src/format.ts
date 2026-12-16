import { LOCALES, type LocaleCode } from './locales'

/**
 * Formatters that never need `Intl` locale data. Numbers are formatted by
 * hand (deterministic, Western digits). Dates use `Intl.DateTimeFormat` only
 * for what the app already relies on (`en-US` + `timeZone` + `formatToParts`);
 * month, weekday and AM/PM words come from the tables below. If even that is
 * missing, Cairo time is computed from UTC with Egypt's DST rule.
 */

export const CAIRO_TIME_ZONE = 'Africa/Cairo'

const MONTHS: { readonly [C in LocaleCode]: readonly string[] } = {
  ar: [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
  ],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}

const MONTHS_LONG_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** Index 0 is Sunday. */
const WEEKDAYS: { readonly [C in LocaleCode]: readonly string[] } = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
}

const DAY_PERIOD: { readonly [C in LocaleCode]: { readonly am: string; readonly pm: string } } = {
  ar: { am: 'ص', pm: 'م' },
  en: { am: 'AM', pm: 'PM' },
}

// ── Numbers ──────────────────────────────────────────────────────────────

export interface NumberOptions {
  /** Default 0. */
  readonly minimumFractionDigits?: number
  /** Default: max(minimumFractionDigits, 3), as `Intl.NumberFormat`. */
  readonly maximumFractionDigits?: number
  /** Thousands separator. Default true. */
  readonly useGrouping?: boolean
}

/** 1234567.891 -> "1,234,567.891" in both locales (Western digits, ASCII separators). */
export function formatNumber(value: number, options: NumberOptions = {}): string {
  if (!Number.isFinite(value)) return String(value)
  const min = options.minimumFractionDigits ?? 0
  const max = Math.max(min, options.maximumFractionDigits ?? Math.max(min, 3))
  const negative = value < 0
  let text = roundHalfExpand(Math.abs(value), max)
  let [whole, fraction = ''] = text.split('.')
  fraction = fraction.replace(/0+$/, '')
  if (fraction.length < min) fraction = fraction.padEnd(min, '0')
  if (options.useGrouping !== false) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  text = fraction ? `${whole}.${fraction}` : whole
  return negative && /[1-9]/.test(text) ? `-${text}` : text
}

/** `toFixed` without exponent notation and with half-away-from-zero rounding on the decimal string. */
function roundHalfExpand(abs: number, digits: number): string {
  if (abs >= 1e21) return String(abs)
  const scaled = Math.round(Number(`${abs}e${digits}`))
  const s = Number.isFinite(scaled) ? String(scaled) : abs.toFixed(digits)
  if (s.includes('e')) return abs.toFixed(digits)
  if (digits === 0) return s
  const padded = s.padStart(digits + 1, '0')
  return `${padded.slice(0, -digits)}.${padded.slice(-digits)}`
}

// ── Dates (Cairo wall-clock) ─────────────────────────────────────────────

export interface WallClock {
  readonly year: number
  readonly month: number // 1-12
  readonly day: number
  readonly weekday: number // 0 = Sunday
  readonly hour: number // 0-23
  readonly minute: number
}

/** Last given weekday (0 = Sunday) of a month, as a UTC day number. */
function lastWeekdayOfMonth(year: number, monthIndex: number, weekday: number): number {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0))
  return last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7)
}

/**
 * Fallback only. Egypt (2023 onward): UTC+3 from the last Friday of April
 * 00:00 local to the last Thursday of October 24:00 local, else UTC+2.
 */
function cairoOffsetMinutes(instant: Date): number {
  const year = instant.getUTCFullYear()
  const start = Date.UTC(year, 3, lastWeekdayOfMonth(year, 3, 5), 0, 0) - 2 * 3600_000
  const end = Date.UTC(year, 9, lastWeekdayOfMonth(year, 9, 4) + 1, 0, 0) - 3 * 3600_000
  const t = instant.getTime()
  return t >= start && t < end ? 180 : 120
}

function wallClockFallback(instant: Date): WallClock {
  const shifted = new Date(instant.getTime() + cairoOffsetMinutes(instant) * 60_000)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  }
}

const EN_WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
}

let cairoFormatter: Intl.DateTimeFormat | null | undefined

function getCairoFormatter(): Intl.DateTimeFormat | null {
  if (cairoFormatter !== undefined) return cairoFormatter
  try {
    cairoFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: CAIRO_TIME_ZONE,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    })
  } catch {
    cairoFormatter = null
  }
  return cairoFormatter
}

/** Reset the cached formatter (tests simulate a missing Intl). */
export function resetFormatterCache(): void {
  cairoFormatter = undefined
}

/** The Cairo wall-clock fields of an instant; never the device time zone. */
export function cairoWallClock(instant: Date): WallClock {
  const fmt = getCairoFormatter()
  if (fmt && typeof fmt.formatToParts === 'function') {
    try {
      const parts: Record<string, string> = {}
      for (const p of fmt.formatToParts(instant)) parts[p.type] = p.value
      const weekday = EN_WEEKDAY_INDEX[parts.weekday ?? '']
      const result = {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        weekday: weekday ?? NaN,
        // Some engines print "24" for midnight under h23/h24 quirks.
        hour: Number(parts.hour) % 24,
        minute: Number(parts.minute),
      }
      if (Object.values(result).every((n) => Number.isFinite(n))) return result
    } catch {
      // fall through to the arithmetic fallback
    }
  }
  return wallClockFallback(instant)
}

export type DateStyle = 'medium' | 'long'

/** "15 ديسمبر 2026" / "15 Dec 2026"; `long` adds the weekday: "الثلاثاء 15 ديسمبر 2026" / "Tue, 15 Dec 2026". */
export function formatDate(locale: LocaleCode, instant: Date, style: DateStyle = 'medium'): string {
  const c = cairoWallClock(instant)
  const month = (locale === 'en' && style === 'long' ? MONTHS_LONG_EN : MONTHS[locale])[c.month - 1]
  const core = `${c.day} ${month} ${c.year}`
  if (style === 'medium') return core
  const weekday = WEEKDAYS[locale][c.weekday]
  return locale === 'ar' ? `${weekday} ${core}` : `${weekday}, ${core}`
}

/** "3:30 م" / "3:30 PM", 12-hour. */
export function formatTime(locale: LocaleCode, instant: Date): string {
  const c = cairoWallClock(instant)
  const period = c.hour < 12 ? DAY_PERIOD[locale].am : DAY_PERIOD[locale].pm
  const hour12 = c.hour % 12 === 0 ? 12 : c.hour % 12
  return `${hour12}:${String(c.minute).padStart(2, '0')} ${period}`
}

export function weekdayName(locale: LocaleCode, weekday: number): string {
  return WEEKDAYS[locale][((weekday % 7) + 7) % 7]
}

export function monthName(locale: LocaleCode, month: number): string {
  return MONTHS[locale][(((month - 1) % 12) + 12) % 12]
}

/** Everything a component needs for one locale. */
export interface Formatters {
  readonly number: (value: number, options?: NumberOptions) => string
  readonly date: (instant: Date, style?: DateStyle) => string
  readonly time: (instant: Date) => string
  /** The Intl tag (Western digits, Gregorian) for code that must call Intl itself. */
  readonly intlTag: string
}

export function createFormatters(locale: LocaleCode): Formatters {
  return {
    number: (value, options) => formatNumber(value, options),
    date: (instant, style) => formatDate(locale, instant, style),
    time: (instant) => formatTime(locale, instant),
    intlTag: LOCALES[locale].intl,
  }
}
