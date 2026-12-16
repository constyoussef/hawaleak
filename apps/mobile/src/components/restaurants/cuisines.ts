import type { MaterialCommunityIcons } from '@expo/vector-icons'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import { attributeChips } from '@/lib/categories'

/** A MaterialCommunityIcons glyph name (food glyphs live there, not in Ionicons). */
export type CuisineGlyph = keyof typeof MaterialCommunityIcons.glyphMap

/** Cuisine option value (the restaurant category's `cuisine` field) -> glyph. */
export const CUISINE_GLYPH: Record<string, CuisineGlyph> = {
  egyptian: 'pot-steam',
  italian: 'pizza',
  american: 'hamburger',
  asian: 'noodles',
  seafood: 'fish',
  grills: 'grill',
  mixed: 'silverware-fork-knife',
}

export const DEFAULT_CUISINE_GLYPH: CuisineGlyph = 'silverware-fork-knife'
/** The "all" tile. */
export const ALL_CUISINES_GLYPH: CuisineGlyph = 'view-grid-outline'

export const cuisineGlyph = (value: string | null | undefined): CuisineGlyph =>
  (value ? CUISINE_GLYPH[value] : undefined) ?? DEFAULT_CUISINE_GLYPH

const attr = (defs: AttributeDefinition[], key: string) => defs.find((d) => d.key === key)

/** The restaurant category's cuisine field, if it has one. */
export const cuisineDefinition = (defs: AttributeDefinition[]) => attr(defs, 'cuisine')

/** The cuisine value stored on a place (any string, even one that is no option). */
export function cuisineValue(place: Pick<PublicPlace, 'attributes'>): string | null {
  const v = place.attributes?.cuisine
  return typeof v === 'string' && v ? v : null
}

/** The place's cuisine as a labelled option; null when unset or not an option (old free text stays hidden). */
export function placeCuisine(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
): { value: string; label: string; glyph: CuisineGlyph } | null {
  const value = cuisineValue(place)
  const option = cuisineDefinition(defs)?.options.find((o) => o.value === value)
  return value && option ? { value, label: option.labelAr, glyph: cuisineGlyph(value) } : null
}

/** "100-200ج": the option label of the `mealPrice` field; null when unset. */
export function mealPriceLabel(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
): string | null {
  const v = place.attributes?.mealPrice
  return attr(defs, 'mealPrice')?.options.find((o) => o.value === v)?.labelAr ?? null
}

export interface RestaurantFeature {
  key: string
  label: string
  icon: CuisineGlyph
}

const FEATURE_ICON: Record<string, CuisineGlyph> = {
  delivery: 'moped-outline',
  open24: 'clock-outline',
  outdoorSeating: 'tree-outline',
  tableReservation: 'calendar-check-outline',
}
const FEATURE_FALLBACK: CuisineGlyph = 'check-circle-outline'

/** Cuisine and meal price are shown on their own; everything else public becomes a read-only feature. */
const SHOWN_ELSEWHERE = new Set(['cuisine', 'mealPrice'])

/** What the page lists as facts: delivery, 24 h, then the other public attribute values in field order. */
export function restaurantFeatures(
  place: Pick<PublicPlace, 'attributes' | 'hasDelivery' | 'isOpen24Hours'>,
  defs: AttributeDefinition[],
): RestaurantFeature[] {
  const out: RestaurantFeature[] = []
  if (place.hasDelivery) out.push({ key: 'delivery', label: 'بيوصّل', icon: FEATURE_ICON.delivery })
  if (place.isOpen24Hours) out.push({ key: 'open24', label: '24 ساعة', icon: FEATURE_ICON.open24 })
  for (const def of [...defs].sort((a, b) => a.sort - b.sort)) {
    if (SHOWN_ELSEWHERE.has(def.key)) continue
    attributeChips([def], place.attributes).forEach((label, i) =>
      out.push({ key: `${def.key}:${i}`, label, icon: FEATURE_ICON[def.key] ?? FEATURE_FALLBACK }),
    )
  }
  return out
}
