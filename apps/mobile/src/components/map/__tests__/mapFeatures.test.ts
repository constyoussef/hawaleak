import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { LIGHT, colorKeys } from '@/theme'
import { boundsOf, filterMapPlaces, toPinCollection } from '../mapFeatures'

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
    expect(features[1].properties.color).toBe(LIGHT.colors.closed)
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
