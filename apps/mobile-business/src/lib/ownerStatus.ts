import type { OwnerPlace } from '@hawaleak/types'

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

const cairoDayKey = (d: Date) => dayFmt.format(d)

/** "9:00 م" for an instant, in Cairo time. */
export function cairoTimeLabel(date: Date): string {
  const parts = timeFmt.formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase() === 'PM' ? 'م' : 'ص'}`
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
): string {
  const word = override.status === 'CLOSED' ? 'مقفول' : 'فاتح'
  const tomorrow = cairoDayKey(override.until) !== cairoDayKey(now)
  return `متسجل: ${word} لحد ${tomorrow ? 'بكرة ' : ''}${cairoTimeLabel(override.until)}`
}
