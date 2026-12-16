import * as RN from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { trackEvent } from '@/lib/usage'
import { RestaurantProfile } from '../RestaurantProfile'
import { restaurant } from './fixtures'

const hidden = { includeHiddenElements: true }
const mockMutate = jest.fn()
const mockBack = jest.fn()

jest.mock('react-native-reanimated', () => require('./reanimatedMock').reanimatedMock())
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
  useIsFocused: () => true,
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/usePlaceActions', () => ({ useSavePlace: () => ({ mutate: mockMutate }) }))
jest.mock('@/components/owner/ClaimThisPlace', () => ({ ClaimThisPlace: () => null }))
jest.mock('@/lib/directions', () => ({ openDirections: jest.fn() }))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn(), whatsappPlace: jest.fn() }))

const renderProfile = (over: Record<string, unknown> = {}) =>
  renderUi(<RestaurantProfile place={restaurant(over)} />)

beforeEach(() => jest.clearAllMocks())

describe('restaurant page: shell', () => {
  it('is Ember whatever the app theme is', () => {
    renderProfile()
    expect(screen.getByTestId('ember-screen')).toBeTruthy()
  })

  it('shows the name as the header, and never the rating', () => {
    renderProfile({ rating: 4.5 })
    expect(screen.getByRole('header', { name: 'كشري الطيب' })).toBeTruthy()
    expect(screen.queryByText(/4\.5/)).toBeNull()
  })

  it('keeps the collapsing top bar (hidden until scrolled) and the floating action bar', () => {
    renderProfile()
    expect(screen.getByTestId('place-top-bar', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByTestId('place-action-bar')).toBeTruthy()
    expect(screen.getByTestId('place-body')).toBeTruthy()
  })

  it('save and back buttons work', () => {
    renderProfile()
    fireEvent.press(screen.getAllByRole('button', { name: 'حفظ' })[0])
    expect(mockMutate).toHaveBeenCalledWith({ id: 'r1', on: true })
    fireEvent.press(screen.getAllByRole('button', { name: 'رجوع' })[0])
    expect(mockBack).toHaveBeenCalled()
  })

  it('counts one PLACE_VIEW per visit', () => {
    const { unmount } = renderProfile()
    expect(trackEvent).toHaveBeenCalledTimes(1)
    expect(trackEvent).toHaveBeenCalledWith('PLACE_VIEW', { placeId: 'r1' })
    fireEvent.press(screen.getByRole('button', { name: /الاتجاهات/ }))
    expect(trackEvent).toHaveBeenCalledTimes(1)
    unmount()
    renderProfile()
    expect(trackEvent).toHaveBeenCalledTimes(2)
  })
})

describe('restaurant page: hero', () => {
  it('uses the cover photo, and falls back to the glyph panel when it fails', () => {
    renderProfile({ coverImage: 'https://x.test/c.jpg' })
    expect(screen.getByTestId('restaurant-hero-photo', hidden)).toBeTruthy()
    expect(screen.queryByTestId('restaurant-hero-fallback', hidden)).toBeNull()
    fireEvent(screen.getByTestId('restaurant-hero-photo', hidden), 'error')
    expect(screen.getByTestId('restaurant-hero-fallback', hidden)).toBeTruthy()
  })

  it('without a photo shows the ember fallback, 260 high', () => {
    renderProfile()
    expect(screen.getByTestId('restaurant-hero-fallback', hidden)).toBeTruthy()
    expect(RN.StyleSheet.flatten(screen.getByTestId('restaurant-hero').props.style).height).toBe(260)
  })

  it('a photo hero is 52% of the window, at most 460', () => {
    jest.spyOn(RN.Dimensions, 'get').mockReturnValue({ width: 390, height: 1000, scale: 3, fontScale: 1 })
    renderProfile({ coverImage: 'https://x.test/c.jpg' })
    expect(RN.StyleSheet.flatten(screen.getByTestId('restaurant-hero').props.style).height).toBe(460)
    jest.restoreAllMocks()
  })
})

describe('restaurant page: panel', () => {
  it('shows the cuisine badge only when set', () => {
    const { unmount } = renderProfile()
    expect(screen.queryByTestId('restaurant-cuisine')).toBeNull()
    unmount()
    renderProfile({ attributes: { cuisine: 'grills' } })
    expect(screen.getByTestId('restaurant-cuisine')).toBeTruthy()
    expect(screen.getByText('مشويات')).toBeTruthy()
  })

  it('shows the status and the distance', () => {
    renderProfile({ distanceKm: 0.4 })
    expect(screen.getByText('فاتح دلوقتي')).toBeTruthy()
    expect(screen.getAllByLabelText('400 م').length).toBeGreaterThan(0)
  })

  it('shows the meal price row only when set', () => {
    const { unmount } = renderProfile()
    expect(screen.queryByText('متوسط الوجبة')).toBeNull()
    unmount()
    renderProfile({ attributes: { mealPrice: 'under100' } })
    expect(screen.getByText('متوسط الوجبة')).toBeTruthy()
    expect(screen.getByText('أقل من 100ج')).toBeTruthy()
  })

  it('lists read-only features (not pressable)', () => {
    renderProfile({
      hasDelivery: true,
      isOpen24Hours: true,
      attributes: { outdoorSeating: true, tableReservation: true },
    })
    for (const label of ['بيوصّل', '24 ساعة', 'جلسات خارجية', 'حجز طاولات مسبق']) {
      expect(screen.getByText(label)).toBeTruthy()
      expect(screen.queryByRole('button', { name: label })).toBeNull()
    }
  })

  it('hides the features block when there are none', () => {
    renderProfile()
    expect(screen.queryByTestId('restaurant-features')).toBeNull()
  })
})

describe('restaurant page: menu', () => {
  it('no menu: no menu section', () => {
    renderProfile()
    expect(screen.queryByText('المنيو')).toBeNull()
    expect(screen.queryByTestId('menu-card')).toBeNull()
  })

  it('an image menu is a card that opens the viewer', () => {
    renderProfile({ menuUrl: 'https://x.test/menu.jpg' })
    expect(screen.getByText('المنيو')).toBeTruthy()
    expect(screen.queryByTestId('menu-viewer')).toBeNull()
    fireEvent.press(screen.getByTestId('menu-card'))
    expect(screen.getByTestId('menu-viewer')).toBeTruthy()
  })

  it('a link menu is a row that opens the URL, with no viewer', () => {
    const linking = jest.spyOn(RN.Linking, 'openURL').mockResolvedValue(true)
    renderProfile({ menuUrl: 'https://facebook.com/menu' })
    expect(screen.queryByTestId('menu-card')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'افتح المنيو' }))
    expect(linking).toHaveBeenCalledWith('https://facebook.com/menu')
    expect(screen.queryByTestId('menu-viewer')).toBeNull()
    linking.mockRestore()
  })
})

describe('restaurant page: sections', () => {
  it('hides offerings, access and address when empty, and keeps the hours section', () => {
    renderProfile()
    expect(screen.queryByText('بيقدّم')).toBeNull()
    expect(screen.queryByTestId('place-access')).toBeNull()
    expect(screen.queryByText('العنوان')).toBeNull()
    expect(screen.getByText('المواعيد')).toBeTruthy()
    expect(screen.getByText(/آخر تحديث/)).toBeTruthy()
  })

  it('shows them when there is something to show', () => {
    renderProfile({
      offerings: 'كشري، طواجن',
      addressAr: 'شارع النصر',
      landmarkAr: 'جنب المسجد',
    })
    expect(screen.getByText('بيقدّم')).toBeTruthy()
    expect(screen.getByText('كشري، طواجن')).toBeTruthy()
    expect(screen.getByText('إزاي توصل')).toBeTruthy()
    expect(screen.getByText('جنب المسجد')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'الاتجاهات إلى شارع النصر' }))
    expect(openDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }))
  })
})

describe('restaurant page: action bar', () => {
  it('with a phone: call is primary, WhatsApp and the way are glass buttons', () => {
    renderProfile({ phone: '01000000000' })
    fireEvent.press(screen.getByRole('button', { name: 'اتصال بـ كشري الطيب' }))
    expect(callPlace).toHaveBeenCalledWith('01000000000', 'r1')
    // no separate WhatsApp number: it falls back to the phone, like the old page
    fireEvent.press(screen.getByRole('button', { name: 'واتساب' }))
    expect(whatsappPlace).toHaveBeenCalledWith('01000000000', 'r1')
    fireEvent.press(screen.getByRole('button', { name: 'الاتجاهات إلى كشري الطيب' }))
    expect(openDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }))
    expect(screen.getByText('الطريق')).toBeTruthy()
  })

  it('uses the WhatsApp number when the place has one', () => {
    renderProfile({ phone: '01000000000', whatsapp: '01222222222' })
    fireEvent.press(screen.getByRole('button', { name: 'واتساب' }))
    expect(whatsappPlace).toHaveBeenCalledWith('01222222222', 'r1')
  })

  it('without a phone but with WhatsApp: WhatsApp becomes the primary', () => {
    renderProfile({ whatsapp: '01222222222' })
    expect(screen.queryByRole('button', { name: /اتصال/ })).toBeNull()
    expect(screen.queryByText('اتصل')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'واتساب كشري الطيب' }))
    expect(whatsappPlace).toHaveBeenCalledWith('01222222222', 'r1')
    expect(screen.getByText('الطريق')).toBeTruthy()
  })

  it('with neither: directions is the primary and there is no WhatsApp or call', () => {
    renderProfile()
    expect(screen.queryByRole('button', { name: /اتصال/ })).toBeNull()
    expect(screen.queryByText('واتساب')).toBeNull()
    expect(screen.queryByText('الطريق')).toBeNull()
    fireEvent.press(screen.getByText('الاتجاهات'))
    expect(openDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }))
  })
})
