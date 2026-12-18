import { StyleSheet } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { trackEvent } from '@/lib/usage'
import PlaceDetailScreen from '../[id]'

const mockPlace: { current: Record<string, unknown> | null } = { current: null }
const mockMutate = jest.fn()
const mockBack = jest.fn()

// The shared Reanimated stand-in has no scroll handler; add what this page uses.
jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const { View, ScrollView } = require('react-native')
  const wrap = (C: unknown) =>
    React.forwardRef((props: object, ref: unknown) =>
      React.createElement(C, { ...props, ref }),
    )
  return {
    __esModule: true,
    default: {
      View: wrap(View),
      ScrollView: wrap(ScrollView),
      createAnimatedComponent: (C: unknown) => C,
    },
    Extrapolation: { CLAMP: 'clamp' },
    Easing: { bezier: () => ({}), linear: () => 0 },
    interpolate: () => 0,
    runOnJS: (fn: unknown) => fn,
    useAnimatedScrollHandler: () => undefined,
    useSharedValue: (initial: unknown) => React.useRef({ value: initial }).current,
    useAnimatedStyle: (factory: () => object) => factory(),
    useReducedMotion: () => false,
    withTiming: (to: unknown) => to,
    withSpring: (to: unknown) => to,
    withRepeat: (to: unknown) => to,
    withSequence: (...steps: unknown[]) => steps[steps.length - 1],
  }
})
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'p1' }),
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/usePlaces', () => ({
  usePlace: () => ({
    data: mockPlace.current,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
}))
jest.mock('@/hooks/usePlaceActions', () => ({
  useSavePlace: () => ({ mutate: mockMutate }),
}))
jest.mock('@/hooks/useCategories', () => {
  const { BUILTIN_CATEGORIES } = jest.requireActual('@/lib/categories')
  return { useCategories: () => BUILTIN_CATEGORIES }
})
jest.mock('@/components/doctors/PlaceDoctors', () => ({ PlaceDoctors: () => null }))
jest.mock('@/components/owner/ClaimThisPlace', () => ({ ClaimThisPlace: () => null }))
jest.mock('@/lib/directions', () => ({ openDirections: jest.fn() }))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn(), whatsappPlace: jest.fn() }))

function place(over: object = {}) {
  const { BUILTIN_CATEGORIES } = jest.requireActual('@/lib/categories')
  // A category with no world of its own: this suite covers the shared page.
  const category = { ...BUILTIN_CATEGORIES.find((c: { slug: string }) => c.slug === 'pharmacy'), slug: 'dental' }
  return {
    id: 'p1',
    type: 'PHARMACY',
    categoryId: category.id,
    category,
    attributes: {},
    name: 'صيدلية النور',
    nameAr: 'صيدلية النور',
    lat: 30,
    lng: 31,
    address: null,
    addressAr: null,
    district: null,
    coverImage: null,
    images: [],
    phone: null,
    whatsapp: null,
    updatedAt: new Date().toISOString(),
    openStatus: null,
    hours: [],
    hoursExceptions: [],
    hasDelivery: false,
    isOpen24Hours: false,
    ...over,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPlace.current = place()
})

describe('place page', () => {
  it('shows the how-to-get-there block only when there is something to show', () => {
    mockPlace.current = place()
    const { unmount } = renderUi(<PlaceDetailScreen />)
    expect(screen.queryByTestId('place-access')).toBeNull()
    unmount()
    mockPlace.current = place({
      entrance: { kind: 'SIDE', descriptionAr: 'الباب الجانبي', description: null, stepFree: null },
      floor: { level: -1, label: '', labelAr: '' },
      landmarkAr: 'جنب المسجد',
    })
    renderUi(<PlaceDetailScreen />)
    expect(screen.getByTestId('place-access')).toBeTruthy()
    expect(screen.getByText('الباب الجانبي')).toBeTruthy()
    expect(screen.getByText('البدروم')).toBeTruthy()
    expect(screen.getByText('جنب المسجد')).toBeTruthy()
  })

  it('keeps the body visible when the entrance animation never advances', () => {
    const reanimated = jest.requireMock('react-native-reanimated')
    const real = reanimated.withTiming
    reanimated.withTiming = () => 0 // the shared value stays at its start
    try {
      renderUi(<PlaceDetailScreen />)
      const style = StyleSheet.flatten(screen.getByTestId('place-body').props.style)
      expect(style.opacity === undefined || style.opacity > 0).toBe(true)
      expect(screen.getByText('الاتجاهات')).toBeTruthy()
    } finally {
      reanimated.withTiming = real
    }
  })

  it('has a collapsing top bar with buttons only (no name)', () => {
    renderUi(<PlaceDetailScreen />)
    // Hidden from assistive tech until the cover has scrolled away.
    const bar = screen.getByTestId('place-top-bar', { includeHiddenElements: true })
    expect(bar).toBeTruthy()
    // the name appears once, in the page header; the bar carries no title
    expect(
      screen.getAllByText('صيدلية النور', { includeHiddenElements: true }),
    ).toHaveLength(1)
  })

  it('wires the save button to the save mutation', () => {
    renderUi(<PlaceDetailScreen />)
    fireEvent.press(screen.getAllByRole('button', { name: 'حفظ' })[0])
    expect(mockMutate).toHaveBeenCalledWith({ id: 'p1', on: true })
  })

  it('hides call and WhatsApp when there is no number, keeps directions', () => {
    renderUi(<PlaceDetailScreen />)
    expect(screen.queryByRole('button', { name: /^اتصال بـ/ })).toBeNull()
    expect(screen.queryByText('واتساب')).toBeNull()
    expect(screen.getByText('الاتجاهات')).toBeTruthy()
  })

  it('shows call and WhatsApp when the place has a phone', () => {
    mockPlace.current = place({ phone: '01000000000' })
    renderUi(<PlaceDetailScreen />)
    expect(screen.getByRole('button', { name: /^اتصال بـ/ })).toBeTruthy()
    expect(screen.getByText('واتساب')).toBeTruthy()
  })

  it('counts one PLACE_VIEW per visit', () => {
    const { unmount } = renderUi(<PlaceDetailScreen />)
    expect(trackEvent).toHaveBeenCalledTimes(1)
    expect(trackEvent).toHaveBeenCalledWith('PLACE_VIEW', { placeId: 'p1' })
    fireEvent.press(screen.getByText('الاتجاهات'))
    expect(trackEvent).toHaveBeenCalledTimes(1)
    unmount()
    renderUi(<PlaceDetailScreen />)
    expect(trackEvent).toHaveBeenCalledTimes(2)
  })

  it('passes the place id to call, WhatsApp and directions', () => {
    mockPlace.current = place({ phone: '01000000000', addressAr: 'شارع النصر' })
    renderUi(<PlaceDetailScreen />)
    fireEvent.press(screen.getByRole('button', { name: /^اتصال بـ/ }))
    fireEvent.press(screen.getByText('واتساب'))
    fireEvent.press(screen.getAllByText('الاتجاهات')[0])
    expect(callPlace).toHaveBeenCalledWith('01000000000', 'p1')
    expect(whatsappPlace).toHaveBeenCalledWith('01000000000', 'p1')
    expect(openDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }))
  })

  it('shows the distance numeral when the data has it, hides it otherwise', () => {
    mockPlace.current = place({ distanceKm: 0.4 })
    const { unmount } = renderUi(<PlaceDetailScreen />)
    expect(screen.getByText('400 م')).toBeTruthy()
    unmount()
    mockPlace.current = place()
    renderUi(<PlaceDetailScreen />)
    expect(screen.queryByText('400 م')).toBeNull()
  })
})
