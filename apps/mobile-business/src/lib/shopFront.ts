import type { LocaleCode } from '@hawaleak/i18n'
import type { MyBusiness, OwnerPlace } from '@hawaleak/types'
import { getHours } from '@/i18n/hours'
import { getShop } from '@/i18n/shop'
import {
  activeOverride,
  cairoDayKey,
  cairoTimeLabel,
  overrideLabel,
} from '@/lib/ownerStatus'

/** Arabic shop strings, kept for tests; screens use `shopText(locale)`. */
export const SHOP_TEXT = getShop('ar').text
export const shopText = (locale?: LocaleCode) => getShop(locale).text

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const weekdayFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Cairo',
  weekday: 'short',
})
/** 0 = Sunday … 6 = Saturday, in Cairo time (matches the hours rows). */
export const cairoWeekday = (d: Date): number =>
  WEEKDAYS.indexOf(weekdayFmt.format(d))

/** 600 → "10 ص", 750 → "12:30 م"; whole hours drop the minutes. */
function compactTime(min: number, locale?: LocaleCode): string {
  const h = getHours(locale)
  const m = ((min % 1440) + 1440) % 1440
  const h24 = Math.floor(m / 60)
  const mm = m % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h24 < 12 ? h.am : h.pm}`
}

/** Today's real hours from the weekly schedule: "النهارده 10 ص - 12 م", "مقفول النهارده", "مفتوح 24 ساعة" or "مفيش مواعيد". */
export function todayHours(
  place: OwnerPlace,
  now = new Date(),
  locale?: LocaleCode,
): string {
  const SHOP_TEXT = shopText(locale)
  if (place.isOpen24Hours) return SHOP_TEXT.open24
  const rows = place.hours ?? []
  if (rows.length === 0) return SHOP_TEXT.noHours
  const today = rows
    .filter((r) => r.weekday === cairoWeekday(now))
    .sort((a, b) => a.opensMin - b.opensMin)
  if (today.length === 0) return SHOP_TEXT.closedToday
  if (today.some((r) => r.opensMin === 0 && r.closesMin === 1440))
    return SHOP_TEXT.open24
  const ranges = today.map(
    (r) =>
      `${compactTime(r.opensMin, locale)} - ${compactTime(r.closesMin, locale)}`,
  )
  return `${SHOP_TEXT.today} ${ranges.join(getHours(locale).listSeparator)}`
}

/** A short line about the hours, built only from what the API returned. */
export function hoursSummary(
  place: OwnerPlace,
  now = new Date(),
  locale?: LocaleCode,
): string {
  const shop = getShop(locale)
  if (place.isOpen24Hours) return shop.text.open24
  const s = place.openStatus
  if (s) {
    if (s.openNow && s.closesAt)
      return shop.closesAt({ when: when(new Date(s.closesAt), now, locale) })
    if (!s.openNow && s.opensAt)
      return shop.opensAt({ when: when(new Date(s.opensAt), now, locale) })
  }
  return todayHours(place, now, locale)
}

function when(at: Date, now: Date, locale?: LocaleCode): string {
  if (isNaN(at.getTime())) return ''
  const day =
    cairoDayKey(at) === cairoDayKey(now) ? '' : getHours(locale).tomorrow
  return `${day}${cairoTimeLabel(at, locale)}`
}

/** What the sign says under the switch. */
export function statusLine(
  place: OwnerPlace,
  now = new Date(),
  locale?: LocaleCode,
): string {
  const override = activeOverride(place, now)
  if (override) return overrideLabel(override, now, locale)
  return hoursSummary(place, now, locale)
}

export const photoCount = (p: OwnerPlace): number =>
  new Set([...(p.coverImage ? [p.coverImage] : []), ...(p.images ?? [])]).size

export type NeedKey =
  | 'suspended'
  | 'rejected'
  | 'pending'
  | 'hidden'
  | 'override'
  | 'photos'
  | 'phone'
  | 'hours'
  | 'landmark'

export interface Need {
  key: NeedKey
  title: string
  hint: string
  /** `warn` rows get an amber dot with the words; the rest a brand dot. */
  tone: 'warn' | 'info'
}

/**
 * The few things that need the owner, computed only from what the API
 * returned for the business and this branch. Nothing is guessed: a missing
 * value is a need, a present one is not.
 */
export function needsFor(
  place: OwnerPlace,
  business: MyBusiness['business'],
  now = new Date(),
  locale?: LocaleCode,
): Need[] {
  const n = getShop(locale).needs
  const out: Need[] = []
  if (business.status === 'SUSPENDED')
    out.push({ key: 'suspended', ...n.suspended, tone: 'warn' })
  if (business.verification === 'REJECTED')
    out.push({ key: 'rejected', ...n.rejected, tone: 'warn' })
  if (business.verification === 'PENDING')
    out.push({ key: 'pending', ...n.pending, tone: 'info' })
  if (business.hiddenAt) out.push({ key: 'hidden', ...n.hidden, tone: 'warn' })
  const override = activeOverride(place, now)
  if (override)
    out.push({
      key: 'override',
      title: overrideLabel(override, now, locale),
      hint: n.override.hint,
      tone: 'info',
    })
  if (photoCount(place) === 0)
    out.push({ key: 'photos', ...n.photos, tone: 'info' })
  if (!place.phone) out.push({ key: 'phone', ...n.phone, tone: 'info' })
  if (!place.isOpen24Hours && (place.hours ?? []).length === 0)
    out.push({ key: 'hours', ...n.hours, tone: 'info' })
  if (!place.landmark && !place.landmarkAr)
    out.push({ key: 'landmark', ...n.landmark, tone: 'info' })
  return out
}
