import type { LocaleCode } from '@hawaleak/i18n'
import type { OwnerPlace } from '@hawaleak/types'
import { getHours } from '@/i18n/hours'

const dayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const timeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Cairo',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

/** YYYY-MM-DD of an instant, in Cairo time. */
export const cairoDayKey = (d: Date) => dayFmt.format(d)

/** "9:00 م" for an instant, in Cairo time. */
export function cairoTimeLabel(date: Date, locale?: LocaleCode): string {
  const h = getHours(locale)
  const parts = timeFmt.formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase() === 'PM' ? h.pm : h.am}`
}

/** The override in force right now, or null (none, or it has ended). */
export function activeOverride(
  place: Pick<OwnerPlace, 'statusOverride' | 'overrideUntil'>,
  now = new Date(),
): { status: 'OPEN' | 'CLOSED'; until: Date } | null {
  if (!place.statusOverride || !place.overrideUntil) return null
  const until = new Date(place.overrideUntil)
  if (isNaN(until.getTime()) || until.getTime() <= now.getTime()) return null
  return { status: place.statusOverride as 'OPEN' | 'CLOSED', until }
}

/** "متسجل: مقفول لحد 9:00 م" (with "بكرة" when it runs into tomorrow). */
export function overrideLabel(
  override: { status: 'OPEN' | 'CLOSED'; until: Date },
  now = new Date(),
  locale?: LocaleCode,
): string {
  const h = getHours(locale)
  const word = override.status === 'CLOSED' ? h.closed : h.open
  const tomorrow = cairoDayKey(override.until) !== cairoDayKey(now)
  return h.override({
    word,
    when: `${tomorrow ? h.tomorrow : ''}${cairoTimeLabel(override.until, locale)}`,
  })
}

const HOUR = 3_600_000
/** The API rejects an override more than 24 h ahead; stay a minute inside it. */
export const MAX_OVERRIDE_MS = 24 * HOUR - 60_000
/** "لحد آخر النهارده" with less than this left rolls over to tomorrow's end. */
const MIN_END_OF_DAY_MS = 30 * 60_000

export type UntilPreset = 'hour' | 'threeHours' | 'endOfDay'

const PRESET_KEYS: readonly UntilPreset[] = ['hour', 'threeHours', 'endOfDay']

/** The "until" choices of the open/close sheet, labelled in `locale`. */
export const untilPresets = (
  locale?: LocaleCode,
): { key: UntilPreset; label: string }[] =>
  PRESET_KEYS.map((key) => ({ key, label: getHours(locale).until[key] }))

const cairoFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
})

/** Cairo's offset from UTC (minutes) at an instant, so Egypt's summer time is handled. */
function cairoOffsetMin(at: Date): number {
  const p = Object.fromEntries(
    cairoFmt.formatToParts(at).map((x) => [x.type, Number(x.value)]),
  )
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour % 24,
    p.minute,
    p.second,
  )
  return Math.round((asUtc - at.getTime()) / 60_000)
}

/** The instant of a Cairo wall-clock time (`dayKey` = YYYY-MM-DD, minutes from midnight). */
export function cairoInstant(dayKey: string, minutes: number): Date {
  const [y, m, d] = dayKey.split('-').map(Number)
  const wall = Date.UTC(y, m - 1, d, 0, minutes)
  let guess = new Date(wall - cairoOffsetMin(new Date(wall)) * 60_000)
  guess = new Date(wall - cairoOffsetMin(guess) * 60_000)
  return guess
}

const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/**
 * When an override should end, as an ISO instant. Always in the future and
 * never more than 24 h ahead (the API's limit).
 */
export function overrideUntil(preset: UntilPreset, now = new Date()): string {
  let until: number
  if (preset === 'hour') until = now.getTime() + HOUR
  else if (preset === 'threeHours') until = now.getTime() + 3 * HOUR
  else {
    const today = cairoDayKey(now)
    let end = cairoInstant(today, 23 * 60 + 59)
    if (end.getTime() - now.getTime() < MIN_END_OF_DAY_MS) {
      end = cairoInstant(addDays(today, 1), 23 * 60 + 59)
    }
    until = end.getTime()
  }
  return new Date(
    Math.min(until, now.getTime() + MAX_OVERRIDE_MS),
  ).toISOString()
}
