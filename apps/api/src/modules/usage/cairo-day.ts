/**
 * Cairo calendar days (ADR-049: totals are per Cairo day). Egypt has summer
 * time, so a day is 23, 24 or 25 hours long: day boundaries are found by
 * asking the time zone, never by adding 24 hours. Days are `YYYY-MM-DD`.
 */

const ZONE = 'Africa/Cairo'
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const MIN = 60_000
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** The Cairo calendar day an instant falls in. */
export const cairoDay = (at: Date): string => DAY_FORMAT.format(at)

/** Whether `s` is a real calendar day (`2027-02-30` is not). */
export function isDay(s: unknown): s is string {
  if (typeof s !== 'string' || !DAY_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/** `day` moved by `n` calendar days (calendar arithmetic, no time zone involved). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Whole days from `a` to `b` (b - a). */
export const daysBetween = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/** The value a `@db.Date` column takes for a day: that date at 00:00 UTC. */
export const dayToDate = (day: string): Date => new Date(`${day}T00:00:00Z`)

/** The day a `@db.Date` value holds. */
export const dateToDay = (d: Date): string => d.toISOString().slice(0, 10)

/**
 * The first instant of a Cairo day: the earliest minute whose Cairo day is
 * `day` or later. (When summer time starts at midnight, 00:00 does not
 * exist and the day starts at 01:00.) Transitions fall on whole minutes.
 */
export function cairoDayStart(day: string): Date {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`)
  // Cairo is UTC+2 or +3: the day starts 2-3 hours before 00:00Z. 6 hours back is
  // surely still the day before, 2 hours on is surely inside the day.
  let lo = Math.floor((utcMidnight - 6 * 60 * MIN) / MIN) // before the day starts
  let hi = Math.floor((utcMidnight + 2 * 60 * MIN) / MIN) // inside the day
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (cairoDay(new Date(mid * MIN)) >= day) hi = mid
    else lo = mid
  }
  return new Date(hi * MIN)
}

/** [start, end) of a Cairo day, as instants. */
export const cairoDayRange = (day: string): { start: Date; end: Date } => ({
  start: cairoDayStart(day),
  end: cairoDayStart(addDays(day, 1)),
})
