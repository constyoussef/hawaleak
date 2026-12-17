import type { PlaceCardItem } from '@/lib/ai/types'

export type DistanceLimit = 1 | 3

export interface ResultFilters {
  openNow: boolean
  /** Up to this many km (straight line); null is "all". */
  maxKm: DistanceLimit | null
  /** One category slug; null is "all". */
  category: string | null
}

export const NO_FILTERS: ResultFilters = {
  openNow: false,
  maxKm: null,
  category: null,
}

export const filtersActive = (f: ResultFilters) =>
  f.openNow || f.maxKm !== null || f.category !== null

/** Client-side filter over the cards already received. A card with no distance is out of any distance limit. */
export function filterCards(
  cards: ReadonlyArray<PlaceCardItem>,
  f: ResultFilters,
): PlaceCardItem[] {
  return cards.filter(
    (c) =>
      (!f.openNow || c.openNow === true) &&
      (f.maxKm === null || (c.distanceKm !== null && c.distanceKm <= f.maxKm)) &&
      (f.category === null || c.categorySlug === f.category),
  )
}

/** Categories present in the cards, first seen first. */
export function categoriesOf(cards: ReadonlyArray<PlaceCardItem>): string[] {
  return [...new Set(cards.map((c) => c.categorySlug))]
}

/** Which filter chips are worth showing for these cards. */
export function filterOptions(cards: ReadonlyArray<PlaceCardItem>) {
  return {
    // Two or more places, else there is nothing to narrow.
    enabled: cards.length > 1,
    hasDistance: cards.some((c) => c.distanceKm !== null),
    categories: categoriesOf(cards),
  }
}
