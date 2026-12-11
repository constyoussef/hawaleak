import type { PublicPlace } from '@hawaleak/types'
import { placeCategory } from '@/lib/categories'
import type { CircleLayerStyle, SymbolLayerStyle } from '@rnmapbox/maps'
import { colorKeys, type ColorKey, type Palette, type Theme } from '@/theme'

export interface MapFilters {
  /** Only places open right now (unknown hours count as not open). */
  openNow: boolean
  /** One category (slug), or every category. */
  category: string | null
}

export const DEFAULT_MAP_FILTERS: MapFilters = {
  openNow: false,
  category: null,
}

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
      const accent =
        colorKeys[key]?.[theme.scheme] ?? theme.colors.categoryNeutral
      return {
        type: 'Feature',
        id: p.id,
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: {
          id: p.id,
          color: closed ? theme.colors.ink3 : accent.fg,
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

/** The palette entries the map layers use; everything comes from tokens. */
export type MapColors = Pick<
  Palette,
  'ink' | 'ink3' | 'surface' | 'onBrand' | 'brand' | 'warm'
>

/** Marker sizes: diameters including the 2px ring. */
export const PIN_SIZE = 28
export const SELECTED_PIN_SIZE = 36
export const PIN_RING = 2
/** Diameter of the brand arc drawn around the selected pin. */
export const SELECTED_ARC_SIZE = 52

/** Mapbox `circle-radius` excludes the stroke, which straddles the edge. */
const circleRadius = (diameter: number) => (diameter - PIN_RING) / 2

const isSelected = (selectedId: string | undefined) => [
  '==',
  ['get', 'id'],
  selectedId ?? '',
]
const isClosed = ['==', ['get', 'closed'], 1]

/**
 * Single pins: 28 circle in the category colour with a 2px surface ring;
 * closed or unknown places are `ink3` grey; the selected one grows to 36
 * (its brand arc is drawn by the screen, since a layer can't draw an arc).
 */
export function pinLayerStyle(
  colors: MapColors,
  selectedId: string | undefined,
): CircleLayerStyle {
  return {
    circleColor: ['case', isClosed, colors.ink3, ['get', 'color']],
    circleRadius: [
      'case',
      isSelected(selectedId),
      circleRadius(SELECTED_PIN_SIZE),
      circleRadius(PIN_SIZE),
    ],
    circleStrokeColor: colors.surface,
    circleStrokeWidth: PIN_RING,
  } as CircleLayerStyle
}

/** Clusters: an `ink` circle with a surface ring, larger as the count grows. */
export function clusterLayerStyle(colors: MapColors): CircleLayerStyle {
  return {
    circleColor: colors.ink,
    circleRadius: ['step', ['get', 'point_count'], 18, 10, 22, 50, 26],
    circleStrokeColor: colors.surface,
    circleStrokeWidth: PIN_RING,
  } as CircleLayerStyle
}

/** The cluster's count. Mapbox can't load the app's numeral font, so this uses the style's own. */
export function clusterCountStyle(colors: MapColors): SymbolLayerStyle {
  return {
    textField: ['get', 'point_count_abbreviated'],
    textSize: 15,
    textColor: colors.onBrand,
    textAllowOverlap: true,
    textIgnorePlacement: true,
  } as SymbolLayerStyle
}

/** "You": a `warm` dot with a `surface` ring, and a soft `warm` halo under it. */
export function userHaloStyle(colors: MapColors): CircleLayerStyle {
  return {
    circleColor: colors.warm,
    circleOpacity: 0.25,
    circleRadius: 22,
  } as CircleLayerStyle
}

export function userDotStyle(colors: MapColors): CircleLayerStyle {
  return {
    circleColor: colors.warm,
    circleRadius: 7.5,
    circleStrokeColor: colors.surface,
    circleStrokeWidth: 3,
  } as CircleLayerStyle
}
