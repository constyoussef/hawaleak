import { restaurantCategory, restaurant } from './fixtures'
import {
  ALL_CUISINES_GLYPH,
  CUISINE_GLYPH,
  DEFAULT_CUISINE_GLYPH,
  cuisineDefinition,
  cuisineGlyph,
  mealPriceLabel,
  placeCuisine,
  restaurantFeatures,
} from '../cuisines'

const { glyphMap } = jest.requireActual('@expo/vector-icons').MaterialCommunityIcons as {
  glyphMap: Record<string, number>
}
const defs = restaurantCategory.attributes

describe('cuisine glyphs', () => {
  it('every glyph exists in MaterialCommunityIcons', () => {
    const used = [...Object.values(CUISINE_GLYPH), DEFAULT_CUISINE_GLYPH, ALL_CUISINES_GLYPH]
    for (const glyph of used) expect(glyphMap[glyph]).toBeDefined()
  })

  it('every feature icon exists too', () => {
    const features = restaurantFeatures(
      restaurant({ hasDelivery: true, isOpen24Hours: true, attributes: { outdoorSeating: true, tableReservation: true } }),
      defs,
    )
    expect(features.length).toBe(4)
    for (const f of features) expect(glyphMap[f.icon]).toBeDefined()
  })

  it('maps the app cuisines and falls back to the fork and knife', () => {
    expect(cuisineGlyph('egyptian')).toBe('pot-steam')
    expect(cuisineGlyph('italian')).toBe('pizza')
    expect(cuisineGlyph('american')).toBe('hamburger')
    expect(cuisineGlyph('asian')).toBe('noodles')
    expect(cuisineGlyph('seafood')).toBe('fish')
    expect(cuisineGlyph('grills')).toBe('grill')
    expect(cuisineGlyph('mixed')).toBe('silverware-fork-knife')
    expect(cuisineGlyph('something-new')).toBe('silverware-fork-knife')
    expect(cuisineGlyph(null)).toBe('silverware-fork-knife')
  })

  it('has a glyph for every option the category defines', () => {
    for (const o of cuisineDefinition(defs)!.options) expect(CUISINE_GLYPH[o.value]).toBeDefined()
  })
})

describe('restaurant facts', () => {
  it('reads the cuisine as a labelled option, hiding free text', () => {
    expect(placeCuisine(restaurant({ attributes: { cuisine: 'italian' } }), defs)).toEqual({
      value: 'italian',
      label: 'إيطالي',
      glyph: 'pizza',
    })
    expect(placeCuisine(restaurant({ attributes: { cuisine: 'شامي' } }), defs)).toBeNull()
    expect(placeCuisine(restaurant(), defs)).toBeNull()
  })

  it('reads the meal price band label', () => {
    expect(mealPriceLabel(restaurant({ attributes: { mealPrice: 'from100to200' } }), defs)).toBe('100-200ج')
    expect(mealPriceLabel(restaurant(), defs)).toBeNull()
  })

  it('lists delivery, 24 h and the other attributes; cuisine and price are not repeated', () => {
    const features = restaurantFeatures(
      restaurant({
        hasDelivery: true,
        attributes: { cuisine: 'italian', mealPrice: 'under100', outdoorSeating: true, tableReservation: false },
      }),
      defs,
    )
    expect(features.map((f) => f.label)).toEqual(['بيوصّل', 'جلسات خارجية'])
  })
})
