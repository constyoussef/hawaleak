import type { LocaleCode } from '@hawaleak/i18n'
import type { PlaceHoursException } from '@hawaleak/types'
import { getHours, weekdayName } from '@/i18n/hours'
import { timeLabel } from './hoursForm'

/** What the "add a special day" form holds. */
export interface ExceptionDraft {
  startsOn: string // YYYY-MM-DD
  endsOn: string
  closed: boolean
  opens: number // minutes from midnight; used when not closed
  closes: number
  label: string
}

export const emptyExceptionDraft = (today: string): ExceptionDraft => ({
  startsOn: today,
  endsOn: today,
  closed: true,
  opens: 10 * 60,
  closes: 18 * 60,
  label: '',
})

const KEY = /^\d{4}-\d{2}-\d{2}$/

/** Draft → API exception; a string is the reason it can't be saved. */
export function draftToException(
  d: ExceptionDraft,
  locale?: LocaleCode,
): PlaceHoursException | string {
  const err = getHours(locale).exception
  if (!KEY.test(d.startsOn) || !KEY.test(d.endsOn)) return err.pickDate
  if (d.endsOn < d.startsOn) return err.endBeforeStart
  if (!d.closed && d.opens === d.closes) return err.sameTimes
  const label = d.label.trim().slice(0, 60)
  return d.closed
    ? {
        startsOn: d.startsOn,
        endsOn: d.endsOn,
        closed: true,
        label: label || null,
      }
    : {
        startsOn: d.startsOn,
        endsOn: d.endsOn,
        closed: false,
        opensMin: d.opens,
        closesMin: d.closes,
        label: label || null,
      }
}

/** API exception → draft (to edit it). */
export function draftFromException(e: PlaceHoursException): ExceptionDraft {
  return {
    startsOn: e.startsOn,
    endsOn: e.endsOn,
    closed: e.closed,
    opens: e.opensMin ?? 10 * 60,
    closes: e.closesMin ?? 18 * 60,
    label: e.label ?? '',
  }
}

/** "الخميس 3/12" for a YYYY-MM-DD key. */
export function dayLabel(key: string, locale?: LocaleCode): string {
  const [y, m, d] = key.split('-').map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${weekdayName(weekday, locale)} ${d}/${m}`
}

/** One list row: "رمضان · 3/3 → 30/3 · مقفول" / "… · 10:00 ص - 6:00 م". */
export function exceptionLabel(e: PlaceHoursException, locale?: LocaleCode): string {
  const h = getHours(locale)
  const range =
    e.startsOn === e.endsOn
      ? dayLabel(e.startsOn, locale)
      : `${dayLabel(e.startsOn, locale)}${h.rangeArrow}${dayLabel(e.endsOn, locale)}`
  const what = e.closed
    ? h.closed
    : `${timeLabel(e.opensMin ?? 0, locale)} - ${timeLabel(e.closesMin ?? 0, locale)}`
  return [e.label, range, what].filter(Boolean).join(' · ')
}

/** The next `count` days from `fromKey` (inclusive) for the date picker. */
export function dayOptions(fromKey: string, count = 180): string[] {
  const [y, m, d] = fromKey.split('-').map(Number)
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10),
  )
}

/** Exceptions sorted by start date, for display and saving. */
export const sortExceptions = (list: PlaceHoursException[]) =>
  [...list].sort((a, b) => a.startsOn.localeCompare(b.startsOn))
