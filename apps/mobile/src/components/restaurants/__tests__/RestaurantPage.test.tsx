import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { RestaurantPage } from '../RestaurantPage'
import { restaurant } from './fixtures'

const mockPush = jest.fn()

jest.mock('react-native-reanimated', () => require('./reanimatedMock').reanimatedMock())
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  useIsFocused: () => true,
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/usePlaceActions', () => ({ useSavePlace: () => ({ mutate: jest.fn() }) }))
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => jest.requireActual('@/lib/categories').BUILTIN_CATEGORIES,
}))
jest.mock('@/components/owner/ClaimThisPlace', () => ({ ClaimThisPlace: () => null }))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))

const render = (over: Record<string, unknown> = {}) => renderUi(<RestaurantPage place={restaurant(over)} />)

beforeEach(() => jest.clearAllMocks())

describe('restaurant page on the shared design', () => {
  it('has the title block with cuisine and district, status and the action row', () => {
    render({
      attributes: { cuisine: 'grills' },
      district: 'فاقوس',
      phone: '0100',
    })
    expect(screen.getByText('مطعم · مشويات · فاقوس')).toBeTruthy()
    expect(screen.getByTestId('place-status-line')).toBeTruthy()
    expect(screen.getByTestId('place-action-row')).toBeTruthy()
  })

  describe('stats boxes', () => {
    it('hide without data', () => {
      render()
      expect(screen.queryByTestId('restaurant-stats')).toBeNull()
    })

    it('show the meal price in words, from a code', () => {
      render({ attributes: { mealPrice: 'from200to400' } })
      expect(screen.getByText('الوجبة في المتوسط')).toBeTruthy()
      expect(screen.getByText('200-400ج')).toBeTruthy()
      expect(screen.queryByText(/from200to400/)).toBeNull()
      expect(screen.queryByTestId('stat-delivery')).toBeNull()
    })

    it('show delivery with "order by phone" only when it has a phone', () => {
      render({ hasDelivery: true, phone: '0100' })
      expect(screen.getByText('متاح')).toBeTruthy()
      expect(screen.getByText('اطلب بالتليفون')).toBeTruthy()
      expect(screen.queryByTestId('stat-meal-price')).toBeNull()
    })

    it('delivery without a phone has no "order by phone"', () => {
      render({ hasDelivery: true })
      expect(screen.getByText('متاح')).toBeTruthy()
      expect(screen.queryByText('اطلب بالتليفون')).toBeNull()
    })
  })

  describe('menu card', () => {
    it('is not drawn without a menu', () => {
      render()
      expect(screen.queryByTestId('menu-card')).toBeNull()
    })

    it('opens the menu screen, and shows no invented items', () => {
      render({ menuUrl: 'https://x.test/menu.jpg' })
      expect(screen.getByText('المنيو')).toBeTruthy()
      expect(screen.getByText('شوف الكل')).toBeTruthy()
      expect(screen.queryByTestId('menu-card-previews')).toBeNull()
      fireEvent.press(screen.getByTestId('menu-card'))
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/place/[id]/menu', params: { id: 'r1' } })
    })

    it('a link menu has an icon tile instead of a photo', () => {
      render({ menuUrl: 'https://facebook.com/menu' })
      expect(screen.getByTestId('menu-card-icon')).toBeTruthy()
    })
  })

  describe('details: only true facts', () => {
    it('lists none when nothing is true', () => {
      render({ attributes: { outdoorSeating: false, tableReservation: false } })
      expect(screen.queryByTestId('place-details')).toBeNull()
    })

    it('lists cuisine, delivery, outdoor seating, reservation, cards and walk-in when true', () => {
      render({
        hasDelivery: true,
        acceptsCards: true,
        attributes: { cuisine: 'italian', outdoorSeating: true, tableReservation: true, walkIn: true },
      })
      const details = screen.getByTestId('place-details')
      expect(details).toBeTruthy()
      for (const label of ['المطبخ', 'بيوصّل', 'جلسات خارجية', 'حجز طاولات مسبق', 'بيقبل كارت']) {
        expect(screen.getByText(label)).toBeTruthy()
      }
    })

    it('does not list what is false', () => {
      render({ hasDelivery: false, acceptsCards: false, attributes: { outdoorSeating: true, tableReservation: false } })
      expect(screen.queryByText('بيوصّل')).toBeNull()
      expect(screen.queryByText('حجز طاولات مسبق')).toBeNull()
      expect(screen.getByText('جلسات خارجية')).toBeTruthy()
    })
  })
})
