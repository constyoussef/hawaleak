import type { PublicPlace } from '@hawaleak/types'
import { placeCategory } from '@/lib/categories'
import { colorKeys, type ColorKey, type Theme } from '@/theme'

export interface MapFilters {
  /** Only places open right now (unknown hours count as not open). */
  openNow: boolean
  /** One category (slug), or every category. */
  category: string | null
}

export const DEFAULT_MAP_FILTERS: MapFilters = { openNow: false, category: null }

export function filterMapPlaces(
  places: PublicPlace[],
  { openNow, category }: MapFilters,
): PublicPlace[] {
  return places.filter(
    (p) =>
      (!category || placeCategory(p).slug === category) &&
      (!openNow || p.openStatus?.openNow === true),
  )
}

export interface PinProperties {
  id: string
  /** Pin fill: the category colour, or the neutral `closed` grey. */
  color: string
  /** 1 when the place is closed or its hours are unknown. */
  closed: 0 | 1
}

export type PinCollection = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  PinProperties
>

/**
 * Places as GeoJSON points for the map's clustered source. Category colour
 * is the only decoration; a closed place turns grey (never red) so open
 * ones stand out.
 */
export function toPinCollection(
  places: PublicPlace[],
  theme: Theme,
): PinCollection {
  return {
    type: 'FeatureCollection',
    features: places.map((p) => {
      const closed = p.openStatus?.openNow !== true
      const key = placeCategory(p).colorKey as ColorKey
      const accent = colorKeys[key]?.[theme.scheme] ?? theme.colors.categoryNeutral
      return {
        type: 'Feature',
        id: p.id,
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: {
          id: p.id,
          color: closed ? theme.colors.closed : accent.fg,
          closed: closed ? 1 : 0,
        },
      }
    }),
  }
}

/** [north-east, south-west] corners around the points, or null when there are none. */
export function boundsOf(
  points: { lat: number; lng: number }[],
): [[number, number], [number, number]] | null {
  if (points.length === 0) return null
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  return [
    [Math.max(...lngs), Math.max(...lats)],
    [Math.min(...lngs), Math.min(...lats)],
  ]
}
