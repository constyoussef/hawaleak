import { filterCards, filtersActive, filterOptions, NO_FILTERS } from '../filters'
import { card } from './cards'

const cards = [
  card('a', { openNow: true, distanceKm: 0.5, categorySlug: 'pharmacy' }),
  card('b', { openNow: false, distanceKm: 2, categorySlug: 'pharmacy' }),
  card('c', { openNow: true, distanceKm: 2.5, categorySlug: 'grocery' }),
  card('d', { openNow: null, distanceKm: null, categorySlug: 'grocery' }),
]
const ids = (f: Parameters<typeof filterCards>[1]) => filterCards(cards, f).map((c) => c.placeId)

describe('result filters', () => {
  it('no filters keeps everything, in order', () => {
    expect(ids(NO_FILTERS)).toEqual(['a', 'b', 'c', 'd'])
    expect(filtersActive(NO_FILTERS)).toBe(false)
  })
  it('open now keeps only places known to be open', () => {
    expect(ids({ ...NO_FILTERS, openNow: true })).toEqual(['a', 'c'])
  })
  it('distance limits, a card with no distance is out', () => {
    expect(ids({ ...NO_FILTERS, maxKm: 1 })).toEqual(['a'])
    expect(ids({ ...NO_FILTERS, maxKm: 3 })).toEqual(['a', 'b', 'c'])
  })
  it('category', () => {
    expect(ids({ ...NO_FILTERS, category: 'grocery' })).toEqual(['c', 'd'])
  })
  it('combined filters intersect, and can be empty', () => {
    expect(ids({ openNow: true, maxKm: 3, category: 'grocery' })).toEqual(['c'])
    expect(ids({ openNow: true, maxKm: 1, category: 'grocery' })).toEqual([])
    expect(filtersActive({ ...NO_FILTERS, maxKm: 1 })).toBe(true)
  })
  it('options come from the cards', () => {
    expect(filterOptions(cards)).toEqual({ enabled: true, hasDistance: true, categories: ['pharmacy', 'grocery'] })
    expect(filterOptions([cards[0]!]).enabled).toBe(false)
    expect(filterOptions([card('x', { distanceKm: null })]).hasDistance).toBe(false)
  })
})
