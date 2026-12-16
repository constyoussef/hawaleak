import type { AreaResolution } from '@hawaleak/types'
import {
  distanceToAreaKm,
  placeCount,
  placesLabel,
  startupArea,
  type ListedArea,
} from '../areas'

const area = (slug: string, over: Partial<ListedArea> = {}): ListedArea => ({
  id: `area_${slug}`,
  slug,
  slugAr: slug,
  nameAr: slug,
  nameEn: slug,
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
  launchedAt: null,
  categories: [],
  ...over,
})

const FAQOUS = area('faqous')
const ZAGAZIG = area('zagazig', { lat: 30.5877, lng: 31.502, radiusKm: 10 })
const inside = (a: ListedArea): AreaResolution => ({
  area: a,
  inside: true,
  distanceKm: 0,
})
const outside = (a: ListedArea, km: number): AreaResolution => ({
  area: a,
  inside: false,
  distanceKm: km,
})

describe('startupArea', () => {
  it('GPS inside an area wins over the saved choice', () => {
    expect(
      startupArea({
        saved: 'faqous',
        areas: [FAQOUS, ZAGAZIG],
        resolution: inside(ZAGAZIG),
      }),
    ).toEqual({ kind: 'area', slug: 'zagazig' })
  })

  it('outside every area, the saved choice is kept', () => {
    expect(
      startupArea({
        saved: 'zagazig',
        areas: [FAQOUS, ZAGAZIG],
        resolution: outside(FAQOUS, 40),
      }),
    ).toEqual({ kind: 'area', slug: 'zagazig' })
  })

  it('outside with nothing saved: the not-in-your-area screen with the nearest area', () => {
    expect(
      startupArea({
        saved: null,
        areas: [FAQOUS],
        resolution: outside(FAQOUS, 40),
      }),
    ).toEqual({
      kind: 'outside',
      nearest: FAQOUS,
      distanceKm: 40,
    })
  })

  it('ignores a saved area that is no longer listed (switched back to collecting)', () => {
    expect(
      startupArea({
        saved: 'gone',
        areas: [FAQOUS],
        resolution: outside(FAQOUS, 3),
      }),
    ).toMatchObject({
      kind: 'outside',
    })
  })

  it('no position: one live area is chosen for the user, several need a pick', () => {
    expect(
      startupArea({ saved: null, areas: [FAQOUS], resolution: null }),
    ).toEqual({
      kind: 'area',
      slug: 'faqous',
    })
    expect(
      startupArea({ saved: null, areas: [FAQOUS, ZAGAZIG], resolution: null }),
    ).toEqual({
      kind: 'pick',
    })
  })

  it('a staff-only collecting area is never auto-chosen, but a saved one is kept', () => {
    const collecting = area('new', { status: 'COLLECTING' })
    const live = { ...FAQOUS, status: 'LIVE' as const }
    expect(
      startupArea({ saved: null, areas: [live, collecting], resolution: null }),
    ).toEqual({
      kind: 'area',
      slug: 'faqous',
    })
    expect(
      startupArea({
        saved: 'new',
        areas: [live, collecting],
        resolution: null,
      }),
    ).toEqual({
      kind: 'area',
      slug: 'new',
    })
  })

  it('no live area at all', () => {
    expect(
      startupArea({
        saved: null,
        areas: [],
        resolution: { area: null, inside: false, distanceKm: null },
      }),
    ).toEqual({
      kind: 'none',
    })
  })
})

describe('area helpers', () => {
  it('distance to the edge, 0 inside', () => {
    expect(distanceToAreaKm(FAQOUS, { lat: 30.73, lng: 31.8 })).toBe(0)
    // Zagazig centre is ~35 km from Faqous centre: ~23 km past the 12 km edge.
    const km = distanceToAreaKm(FAQOUS, { lat: ZAGAZIG.lat, lng: ZAGAZIG.lng })
    expect(km).toBeGreaterThan(20)
    expect(km).toBeLessThan(26)
  })

  it('counts and labels places', () => {
    expect(
      placeCount(
        area('x', {
          categories: [
            { slug: 'a', count: 3 },
            { slug: 'b', count: 2 },
          ],
        }),
      ),
    ).toBe(5)
    expect([0, 1, 2, 5, 40].map((n) => placesLabel(n))).toEqual([
      'لسه مفيش أماكن',
      'مكان واحد',
      'مكانين',
      '5 أماكن',
      '40 مكان',
    ])
  })
})
