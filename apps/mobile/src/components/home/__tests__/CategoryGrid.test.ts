jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('expo-router', () => ({ useRouter: () => ({}), Stack: { Screen: () => null } }))

import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { buildGridItems } from '../CategoryGrid'

const build = (counts: Record<string, number>, onDoctors?: () => void) =>
  buildGridItems({
    categories: BUILTIN_CATEGORIES.map((c) => ({ ...c, supportsDoctors: c.slug === 'clinic' })),
    counts,
    doctorsTotal: 2,
    onCategory: jest.fn(),
    onDoctors,
  })

describe('buildGridItems', () => {
  it('has a tile for every active category, even with no places', () => {
    const items = build({})
    expect(items.map((i) => i.key)).toEqual(['pharmacy', 'restaurant', 'clinic', 'cafe', 'barbershop', 'gym'])
    expect(items.every((i) => i.caption === 'جاي قريب')).toBe(true)
  })

  it('counts with the right Arabic plural', () => {
    const items = build({ pharmacy: 1, restaurant: 2, clinic: 3, cafe: 11 })
    expect(items.slice(0, 4).map((i) => i.caption)).toEqual(['مكان واحد', 'مكانين', '3 أماكن', '11 مكان'])
  })

  it('puts the doctors tile right after the clinics, with its own count', () => {
    const items = build({ clinic: 3 }, jest.fn())
    const keys = items.map((i) => i.key)
    expect(keys.indexOf('doctors')).toBe(keys.indexOf('clinic') + 1)
    expect(items.find((i) => i.key === 'doctors')?.caption).toBe('دكتورين')
  })

  it('a category added in the admin gets a tile with the generic motif and no code change', () => {
    const lab = { ...BUILTIN_CATEGORIES[0], id: 'cat_lab', slug: 'lab', pluralAr: 'معامل', sort: 99 }
    const items = buildGridItems({
      categories: [...BUILTIN_CATEGORIES, lab],
      counts: { lab: 5 },
        doctorsTotal: undefined,
      onCategory: jest.fn(),
      onDoctors: undefined,
    })
    const tile = items[items.length - 1]
    expect([tile.key, tile.label, tile.caption]).toEqual(['lab', 'معامل', '5 أماكن'])
  })

  it('doctors with an unknown count (loading or failed) are neither "coming" nor given a caption', () => {
    const items = buildGridItems({
      categories: BUILTIN_CATEGORIES.map((c) => ({ ...c, supportsDoctors: c.slug === 'clinic' })),
      counts: { clinic: 3 },
      doctorsTotal: undefined,
      onCategory: jest.fn(),
      onDoctors: jest.fn(),
    })
    const d = items.find((i) => i.key === 'doctors')!
    expect([d.unknown, d.caption]).toEqual([true, ''])
  })
})
