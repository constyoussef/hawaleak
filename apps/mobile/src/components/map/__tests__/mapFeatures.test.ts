import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { LIGHT } from '@/theme'
import { boundsOf, filterMapPlaces, toPinCollection } from '../mapFeatures'

const place = (over: Partial<PublicPlace>): PublicPlace =>
  ({
    id: 'p',
    type: PlaceType.PHARMACY,
    lat: 30.73,
    lng: 31.8,
    openStatus: { openNow: true },
    ...over,
  }) as unknown as PublicPlace

const open = place({ id: 'a' })
const closed = place({ id: 'b', type: PlaceType.CLINIC, openStatus: { openNow: false } })
const unknown = place({ id: 'c', openStatus: null })

describe('filterMapPlaces', () => {
  it('keeps everything with no filter', () => {
    expect(filterMapPlaces([open, closed, unknown], { openNow: false, type: null })).toHaveLength(3)
  })

  it('open now drops closed and unknown hours', () => {
    expect(
      filterMapPlaces([open, closed, unknown], { openNow: true, type: null }).map((p) => p.id),
    ).toEqual(['a'])
  })

  it('filters by category', () => {
    expect(
      filterMapPlaces([open, closed], { openNow: false, type: PlaceType.CLINIC }).map((p) => p.id),
    ).toEqual(['b'])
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
