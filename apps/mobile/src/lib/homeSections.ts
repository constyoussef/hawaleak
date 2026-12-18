import type { LocaleCode } from '@hawaleak/i18n'
import type { PublicPlace } from '@hawaleak/types'
import { formatText } from '@/i18n/formatText'
import { currentLocale } from '@/i18n/current'
import { cairoTimeLabel, isNightInCairo } from './format'

/** How many open pharmacies the night card lists. */
export const NIGHT_LIMIT = 2

/** Delivery strip: hidden below this many places, so it never looks thin. */
export const DELIVERY_MIN = 3

/** Most places in a horizontal strip on home. */
export const STRIP_LIMIT = 10

/** The quick filters on home, as the search screen's route params. */
export type HomeFilter = 'openNow' | 'delivery' | 'open24h'

export const filterHref = (filter: HomeFilter) => `/search?${filter}=1`

/**
 * The night card shows between 22:00 and 06:00 (the Cairo hours used by the
 * rest of the app), and only when at least one pharmacy is open.
 */
export function showNightCard(openPharmacies: number, now = new Date()): boolean {
  return openPharmacies >= 1 && isNightInCairo(now)
}

/** "24 ساعة" for a place open around the clock, else "يقفل 2:00 ص"; null when it is not open or has no hours. */
export function closesText(
  place: Pick<PublicPlace, 'openStatus' | 'isOpen24Hours'>,
  locale: LocaleCode = currentLocale(),
): string | null {
  const t = formatText(locale)
  const status = place.openStatus
  if (!status?.openNow) return null
  if (!status.closesAt) return t.hours24
  return t.open.closes({ time: cairoTimeLabel(new Date(status.closesAt), locale) })
}
