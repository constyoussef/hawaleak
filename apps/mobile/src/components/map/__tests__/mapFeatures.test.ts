import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { LIGHT, colorKeys } from '@/theme'
import {
  PIN_RING,
  PIN_SIZE,
  SELECTED_PIN_SIZE,
  boundsOf,
  clusterCountStyle,
  clusterLayerStyle,
  filterMapPlaces,
  pinLayerStyle,
  toPinCollection,
  userDotStyle,
  userHaloStyle,
} from '../mapFeatures'

const place = (over: Partial<PublicPlace>): PublicPlace =>
  ({
    id: 'p',
    type: PlaceType.PHARMACY,
    lat: 30.73,
    lng: 31.8,
    category: BUILTIN_CATEGORIES.find((c) => c.slug === 'pharmacy'),
    openStatus: { openNow: true },
    ...over,
  }) as unknown as PublicPlace

const open = place({ id: 'a' })
const clinic = BUILTIN_CATEGORIES.find((c) => c.slug === 'clinic')!
const closed = place({ id: 'b', type: PlaceType.CLINIC, category: clinic, openStatus: { openNow: false } })
// A category added in the admin: no legacy type.
const bakery = place({
  id: 'd',
  type: null,
  category: { ...clinic, id: 'cat_x', slug: 'bakery', colorKey: 'cyan', supportsDoctors: false },
})
const unknown = place({ id: 'c', openStatus: null })

describe('filterMapPlaces', () => {
  it('keeps everything with no filter', () => {
    expect(filterMapPlaces([open, closed, unknown], { openNow: false, category: null })).toHaveLength(3)
  })

  it('open now drops closed and unknown hours', () => {
    expect(
      filterMapPlaces([open, closed, unknown], { openNow: true, category: null }).map((p) => p.id),
    ).toEqual(['a'])
  })

  it('filters by category', () => {
    expect(
      filterMapPlaces([open, closed, bakery], { openNow: false, category: 'clinic' }).map((p) => p.id),
    ).toEqual(['b'])
    expect(
      filterMapPlaces([open, closed, bakery], { openNow: false, category: 'bakery' }).map((p) => p.id),
    ).toEqual(['d'])
  })
})

describe('toPinCollection', () => {
  it('open pins take the category colour; closed and unknown are grey, never red', () => {
    const { features } = toPinCollection([open, closed, unknown], LIGHT)
    expect(features[0].properties).toEqual({
      id: 'a',
      color: LIGHT.colors.category.PHARMACY.fg,
      closed: 0,
    })
    // A new category's pin uses its own colour key; it has no legacy type.
    expect(toPinCollection([bakery], LIGHT).features[0].properties.color).toBe(colorKeys.cyan.light.fg)
    expect(features[1].properties.color).toBe(LIGHT.colors.ink3)
    expect(features[1].properties.closed).toBe(1)
    expect(features[2].properties.closed).toBe(1)
    for (const f of features) expect(f.properties.color).not.toBe(LIGHT.colors.danger)
  })

  it('uses GeoJSON [lng, lat] order', () => {
    expect(toPinCollection([open], LIGHT).features[0].geometry.coordinates).toEqual([31.8, 30.73])
  })
})

describe('boundsOf', () => {
  it('is null with no points', () => {
    expect(boundsOf([])).toBeNull()
  })

  it('returns [north-east, south-west] as [lng, lat]', () => {
    expect(
      boundsOf([
        { lat: 30.7, lng: 31.9 },
        { lat: 30.8, lng: 31.7 },
      ]),
    ).toEqual([
      [31.9, 30.8],
      [31.7, 30.7],
    ])
  })
})

describe('marker styles come from palette tokens', () => {
  const c = LIGHT.colors

  it('pins: category colour, surface ring, closed = ink3, selected grows to 36', () => {
    const style = pinLayerStyle(c, 'a') as unknown as Record<string, unknown>
    expect(style.circleStrokeColor).toBe(c.surface)
    expect(style.circleStrokeWidth).toBe(PIN_RING)
    expect(style.circleColor).toEqual(['case', ['==', ['get', 'closed'], 1], c.ink3, ['get', 'color']])
    expect(style.circleRadius).toEqual([
      'case',
      ['==', ['get', 'id'], 'a'],
      (SELECTED_PIN_SIZE - PIN_RING) / 2,
      (PIN_SIZE - PIN_RING) / 2,
    ])
  })

  it('clusters are ink circles with a numeral count in the on-brand colour', () => {
    const circle = clusterLayerStyle(c) as unknown as Record<string, unknown>
    expect(circle.circleColor).toBe(c.ink)
    expect(circle.circleStrokeColor).toBe(c.surface)
    expect((clusterCountStyle(c) as unknown as Record<string, unknown>).textColor).toBe(c.onBrand)
  })

  it('the user is a warm dot with a soft warm halo', () => {
    expect((userDotStyle(c) as unknown as Record<string, unknown>).circleColor).toBe(c.warm)
    const halo = userHaloStyle(c) as unknown as Record<string, unknown>
    expect(halo.circleColor).toBe(c.warm)
    expect(halo.circleOpacity as number).toBeLessThan(0.5)
  })

  it('contains no colour literals other than palette values', () => {
    const all = JSON.stringify([pinLayerStyle(c, undefined), clusterLayerStyle(c), clusterCountStyle(c), userDotStyle(c), userHaloStyle(c)])
    const palette = new Set(Object.values(c).filter((v) => typeof v === 'string'))
    for (const m of all.match(/#[0-9a-fA-F]{3,8}/g) ?? []) expect(palette.has(m)).toBe(true)
  })
})
