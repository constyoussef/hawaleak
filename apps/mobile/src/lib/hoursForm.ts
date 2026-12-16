import type { PlaceHoursRow } from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { formatText, weekdayName } from '@/i18n/formatText'
import { currentLocale } from '@/i18n/current'

/**
 * Egyptian week order for display: Saturday first. Values are JS weekdays;
 * `label` is the day's name in the saved language.
 */
export const WEEK: readonly { readonly day: number; readonly label: string }[] =
  [6, 0, 1, 2, 3, 4, 5].map((day) => ({
    day,
    get label() {
      return weekdayName(day)
    },
  }))

export type Interval = { opens: number; closes: number } // minutes from midnight

/** What the staff hours editor holds. */
export type HoursForm =
  | { mode: 'always' } // open 24 h, every day
  | { mode: 'same'; interval: Interval; closedDays: number[] } // same hours, some days off
  | { mode: 'perDay'; days: Record<number, Interval | null> } // null = closed that day

export const DEFAULT_HOURS: HoursForm = {
  mode: 'same',
  interval: { opens: 9 * 60, closes: 23 * 60 },
  closedDays: [],
}

/** Editor state → the API's weekly rows. */
export function toWeekly(form: HoursForm): PlaceHoursRow[] {
  const all = WEEK.map((w) => w.day).sort()
  switch (form.mode) {
    case 'always':
      return all.map((weekday) => ({ weekday, opensMin: 0, closesMin: 1440 }))
    case 'same':
      return all
        .filter((d) => !form.closedDays.includes(d))
        .map((weekday) => ({
          weekday,
          opensMin: form.interval.opens,
          closesMin: form.interval.closes,
        }))
    case 'perDay':
      return all.flatMap((weekday) => {
        const i = form.days[weekday]
        return i ? [{ weekday, opensMin: i.opens, closesMin: i.closes }] : []
      })
  }
}

/** The API's weekly rows → the simplest editor state that reproduces them. */
export function fromWeekly(rows: PlaceHoursRow[]): HoursForm {
  if (rows.length === 0) return DEFAULT_HOURS
  const byDay = new Map<number, PlaceHoursRow[]>()
  for (const r of rows)
    byDay.set(r.weekday, [...(byDay.get(r.weekday) ?? []), r])
  // The editor holds one interval per day; several (e.g. a midday break) → keep the first.
  const firstOf = (d: number) => byDay.get(d)?.[0]
  const days = Object.fromEntries(
    WEEK.map(({ day }) => {
      const r = firstOf(day)
      return [day, r ? { opens: r.opensMin, closes: r.closesMin } : null]
    }),
  ) as Record<number, Interval | null>

  const open = Object.values(days).filter((i): i is Interval => !!i)
  if (
    open.length === 7 &&
    open.every((i) => i.opens === 0 && i.closes === 1440)
  )
    return { mode: 'always' }
  const [first] = open
  if (
    first &&
    open.every((i) => i.opens === first.opens && i.closes === first.closes)
  ) {
    const closedDays = WEEK.map((w) => w.day).filter((d) => !days[d])
    return { mode: 'same', interval: first, closedDays }
  }
  return { mode: 'perDay', days }
}

/** 540 → "9:00 ص", 1290 → "9:30 م", 0/1440 → "12:00 ص". */
export function timeLabel(
  min: number,
  locale: LocaleCode = currentLocale(),
): string {
  const t = formatText(locale)
  const m = ((min % 1440) + 1440) % 1440
  const h24 = Math.floor(m / 60)
  const mm = String(m % 60).padStart(2, '0')
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${mm} ${h24 < 12 ? t.am : t.pm}`
}

/** Closing at or before opening means it runs past midnight. */
export const pastMidnight = (i: Interval) =>
  i.closes <= i.opens && !(i.opens === 0 && i.closes === 1440)

/** Half-hour slots for the time picker. */
export const TIME_SLOTS = Array.from({ length: 48 }, (_, k) => k * 30)

/** One weekday of a weekly schedule: "إجازة", "24 ساعة" or "9:00 ص - 2:00 م ، 5:00 م - 9:00 م". */
export function dayHoursLabel(
  rows: PlaceHoursRow[],
  weekday: number,
  locale: LocaleCode = currentLocale(),
): string {
  const t = formatText(locale)
  const day = rows
    .filter((r) => r.weekday === weekday)
    .sort((a, b) => a.opensMin - b.opensMin)
  if (day.length === 0) return t.hours.dayOff
  if (day.some((r) => r.opensMin === 0 && r.closesMin === 1440))
    return t.hours24
  return day
    .map((r) =>
      t.hours.range({
        from: timeLabel(r.opensMin, locale),
        to: timeLabel(r.closesMin, locale),
      }),
    )
    .join(t.hours.rangeJoin)
}
