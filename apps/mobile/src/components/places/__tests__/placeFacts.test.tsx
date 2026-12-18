import { screen } from '@testing-library/react-native'
import type { Category, PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { CafeProfile, PharmacyProfile } from '@/components/worlds/profile/openings'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { priceText } from '../placeFacts'

jest.mock('react-native-reanimated', () =>
  require('@/components/restaurants/__tests__/reanimatedMock').reanimatedMock(),
)
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }))
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign(() => null, { glyphMap: {} }) }))
jest.mock('@/hooks/usePlaceActions', () => ({ useSavePlace: () => ({ mutate: jest.fn() }) }))
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => jest.requireActual('@/lib/categories').BUILTIN_CATEGORIES,
}))
jest.mock('@/components/owner/ClaimThisPlace', () => ({ ClaimThisPlace: () => null }))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))

const tint = { fg: '#0F766E', soft: '#DDF0EE', solid: '#0F766E', onSolid: '#FFFFFF' }
const cat = (slug: string) => BUILTIN_CATEGORIES.find((c) => c.slug === slug) as Category
const place = (slug: string, over: Record<string, unknown> = {}) =>
  ({
    id: 'p1',
    name: 'x',
    nameAr: 'مكان',
    categoryId: cat(slug).id,
    category: cat(slug),
    attributes: {},
    phone: null,
    whatsapp: null,
    coverImage: null,
    images: [],
    hours: [],
    hoursExceptions: [],
    isOpen24Hours: false,
    hasDelivery: false,
    acceptsCards: false,
    lat: 30,
    lng: 31,
    updatedAt: new Date().toISOString(),
    openStatus: null,
    ...over,
  }) as unknown as PublicPlace

describe('delivery and card rows on any category', () => {
  it('a pharmacy with delivery lists «بيوصّل»', () => {
    renderUi(<PharmacyProfile place={place('pharmacy', { hasDelivery: true })} tint={tint} />)
    expect(screen.getByText('بيوصّل')).toBeTruthy()
  })

  it('a cafe shows its price (free text) and card payment', () => {
    renderUi(
      <CafeProfile place={place('cafe', { attributes: { orderPrice: '50-120ج' }, acceptsCards: true })} tint={tint} />,
    )
    expect(screen.getByText('50-120ج')).toBeTruthy()
    expect(screen.getByText('بيقبل كارت')).toBeTruthy()
  })

  it('without them, neither row appears', () => {
    renderUi(<CafeProfile place={place('cafe')} tint={tint} />)
    expect(screen.queryByText('بيوصّل')).toBeNull()
    expect(screen.queryByText('بيقبل كارت')).toBeNull()
  })
})

describe('priceText', () => {
  const defs = cat('restaurant').attributes
  it('uses the option label, in the locale', () => {
    expect(priceText({ attributes: { mealPrice: 'over400' } }, defs, 'mealPrice')).toBe('أكثر من 400ج')
    expect(priceText({ attributes: { mealPrice: 'over400' } }, defs, 'mealPrice', [], 'en')).toBe('Over 400 EGP')
  })
  it('formats a known code that is no option, and hides an unknown one', () => {
    expect(priceText({ attributes: { mealPrice: 'from50to90' } }, defs, 'mealPrice')).toBe('50-90ج')
    expect(priceText({ attributes: { mealPrice: 'weird_code' } }, defs, 'mealPrice')).toBeNull()
  })
  it('reads an alias, and null when unset', () => {
    expect(priceText({ attributes: { avgMealPrice: '100-150ج' } }, defs, 'mealPrice', ['avgMealPrice'])).toBe('100-150ج')
    expect(priceText({ attributes: {} }, defs, 'mealPrice')).toBeNull()
  })
})
