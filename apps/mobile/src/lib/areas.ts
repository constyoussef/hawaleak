import type {
  AreaResolution,
  AreaStatus,
  AreaWithCounts,
} from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { formatText } from '@/i18n/formatText'
import { placesCount } from './plurals'

/**
 * An area from GET /areas. Anonymous callers only get LIVE areas, without
 * `status`; staff tokens get every area with its status (M1.3).
 */
export type ListedArea = AreaWithCounts & { status?: AreaStatus }

/**
 * What the app does on launch (M1.3):
 * - `area`: browse this area.
 * - `outside`: GPS is outside every live area: say so, offer the nearest.
 * - `pick`: no position and several areas: the user chooses.
 * - `none`: no area is live yet.
 */
export type AreaStart =
  | { kind: 'area'; slug: string }
  | { kind: 'outside'; nearest: ListedArea | null; distanceKm: number | null }
  | { kind: 'pick' }
  | { kind: 'none' }

export const isLive = (a: ListedArea) => (a.status ?? 'LIVE') === 'LIVE'

/**
 * Decide the launch area. GPS inside an area wins, so the app follows the
 * user when they travel; outside every area (or without a position) the
 * saved choice is kept, so nobody is asked again on every launch. With no
 * position and a single live area there is nothing to choose.
 */
export function startupArea({
  saved,
  areas,
  resolution,
}: {
  saved: string | null
  areas: ListedArea[]
  /** GET /areas/resolve for the user's position; null without a position. */
  resolution: AreaResolution | null
}): AreaStart {
  const listed = (slug: string | null | undefined) =>
    slug ? areas.find((a) => a.slug === slug) : undefined
  const here = listed(resolution?.area?.slug)
  if (resolution?.inside && here) return { kind: 'area', slug: here.slug }
  if (listed(saved)) return { kind: 'area', slug: saved! }
  const live = areas.filter(isLive)
  if (live.length === 0) return { kind: 'none' }
  if (resolution) {
    return {
      kind: 'outside',
      nearest: here ?? null,
      distanceKm: here ? resolution.distanceKm : null,
    }
  }
  if (live.length === 1) return { kind: 'area', slug: live[0].slug }
  return { kind: 'pick' }
}

/** Places in an area, all categories together. */
export const placeCount = (area: Pick<AreaWithCounts, 'categories'>) =>
  area.categories.reduce((sum, c) => sum + c.count, 0)

const toRad = (d: number) => (d * Math.PI) / 180

/** Kilometres from a point to the area's edge; 0 inside it. */
export function distanceToAreaKm(
  area: Pick<AreaWithCounts, 'lat' | 'lng' | 'radiusKm'>,
  point: { lat: number; lng: number },
): number {
  const dLat = toRad(point.lat - area.lat)
  const dLng = toRad(point.lng - area.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(area.lat)) *
      Math.cos(toRad(point.lat)) *
      Math.sin(dLng / 2) ** 2
  const centreKm = 2 * 6371 * Math.asin(Math.sqrt(h))
  return Math.max(0, centreKm - area.radiusKm)
}

/** "مكان واحد", "مكانين", "5 أماكن", "40 مكان"; nothing yet says so. */
export function placesLabel(
  n: number,
  locale: LocaleCode = currentLocale(),
): string {
  return n === 0 ? formatText(locale).counts.noPlaces : placesCount(n, locale)
}
