/** Date range for the usage page. Days are Cairo calendar days, YYYY-MM-DD (ADR-049). */

export const USAGE_PRESETS = [7, 30, 90] as const
export type UsagePreset = (typeof USAGE_PRESETS)[number]
export const DEFAULT_USAGE_PRESET: UsagePreset = 30

/** Today's calendar day in Cairo. */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

/** `day` moved by `delta` days (calendar arithmetic in UTC, so no DST surprises). */
export function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

/** The `?range=` value as a preset; anything else is the default (30). */
export function parsePreset(raw: string | undefined): UsagePreset {
  const n = Number(raw)
  return (USAGE_PRESETS as readonly number[]).includes(n) ? (n as UsagePreset) : DEFAULT_USAGE_PRESET
}

/** The last `preset` days up to and including today (Cairo). */
export function rangeFor(preset: UsagePreset, now: Date = new Date()): { from: string; to: string } {
  const to = cairoToday(now)
  return { from: shiftDay(to, -(preset - 1)), to }
}
