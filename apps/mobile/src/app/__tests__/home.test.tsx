import { ScrollView, StyleSheet } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import HomeScreen from '../(tabs)/index'

const mockArea = jest.fn()
const mockBrowse = jest.fn()

const mockPush = jest.fn()
const mockTiles = jest.fn()
const mockDaytime = jest.fn(() => true)
const mockDoctors = { on: true }
const mockChoose = jest.fn()

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({
  useArea: () => mockArea(),
  useAreaStartup: () => undefined,
}))
jest.mock('@/hooks/useUserLocation', () => ({
  useUserLocation: () => ({ location: null, resolved: true }),
}))
jest.mock('@/store/useAreaStore', () => ({
  useAreaStore: { getState: () => ({ choose: mockChoose }) },
}))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: () => mockBrowse(),
}))
jest.mock('@/hooks/useCategories', () => {
  const { BUILTIN_CATEGORIES } = jest.requireActual('@/lib/categories')
  return {
    useCategories: () =>
      BUILTIN_CATEGORIES.map((c: { slug: string }) => ({
        ...c,
        supportsDoctors: c.slug === 'clinic' && mockDoctors.on,
      })),
  }
})
jest.mock('@/lib/doctors', () => ({
  ...jest.requireActual('@/lib/doctors'),
  isDoctorsCardHours: () => mockDaytime(),
}))
jest.mock('@/components/places/CategoryTiles', () => ({
  CategoryTiles: (props: object) => {
    mockTiles(props)
    return null
  },
}))
jest.mock('@/components/doctors/DoctorsTodayCard', () => ({
  DoctorsTodayCard: () => null,
}))
jest.mock('@/components/places/NightPharmacyCard', () => ({
  NightPharmacyCard: () => null,
}))

const pending = { isPending: true, isError: false, data: undefined, refetch: jest.fn() }
const FAQOUS = {
  id: 'area_faqous',
  slug: 'faqous',
  nameAr: 'فاقوس',
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
  categories: [{ slug: 'pharmacy', count: 3 }],
}
const areaState = (over: object) => ({ ...pending, start: null, areas: [FAQOUS], ...over })

describe('HomeScreen', () => {
  it('keeps the body visible when the entrance animation never advances', () => {
    const reanimated = jest.requireMock('react-native-reanimated')
    const real = reanimated.withTiming
    reanimated.withTiming = () => 0 // the shared value stays at its start
    try {
      mockArea.mockReturnValue(areaState({ isPending: false, data: FAQOUS }))
      mockBrowse.mockReturnValue(pending)
      renderUi(<HomeScreen />)
      const style = StyleSheet.flatten(screen.getByTestId('home-body').props.style)
      expect(style.opacity === undefined || style.opacity > 0).toBe(true)
    } finally {
      reanimated.withTiming = real
    }
  })

  it('shows skeletons, not a spinner, on first load', () => {
    mockArea.mockReturnValue(areaState({}))
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByTestId('home-tiles-skeleton')).toBeTruthy()
    expect(screen.getByText('محتاج إيه؟')).toBeTruthy()
  })

  it('shows open-now skeleton rows once the area is known', () => {
    mockArea.mockReturnValue(areaState({ isPending: false, data: FAQOUS }))
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByTestId('home-open-skeleton')).toBeTruthy()
    expect(screen.getByText('فاقوس')).toBeTruthy()
    expect(screen.queryByTestId('home-tiles-skeleton')).toBeNull()
  })

  it('opens the area switcher from the area name', () => {
    mockArea.mockReturnValue(areaState({ isPending: false, data: FAQOUS }))
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    fireEvent.press(screen.getByLabelText('المنطقة: فاقوس'))
    expect(mockPush).toHaveBeenCalledWith('/areas')
  })

  it('outside every area: says so, names the nearest area and lets the user browse it', () => {
    mockArea.mockReturnValue(
      areaState({
        isPending: false,
        start: { kind: 'outside', nearest: FAQOUS, distanceKm: 40 },
      }),
    )
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByText('حواليك لسه مش في منطقتك')).toBeTruthy()
    expect(screen.getByText(/أقرب منطقة ليك فاقوس، على بعد حوالي 40 كم/)).toBeTruthy()
    expect(screen.queryByText('محتاج إيه؟')).toBeNull()
    fireEvent.press(screen.getByText('فاقوس'))
    expect(mockChoose).toHaveBeenCalledWith('faqous')
  })

  it('no position and several areas: asks the user to pick', () => {
    mockArea.mockReturnValue(
      areaState({
        isPending: false,
        start: { kind: 'pick' },
        areas: [FAQOUS, { ...FAQOUS, id: 'area_z', slug: 'zagazig', nameAr: 'الزقازيق' }],
      }),
    )
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByText('اختار منطقتك')).toBeTruthy()
    expect(screen.getByText('الزقازيق')).toBeTruthy()
  })

  describe('featured tile and tab inset', () => {
    beforeEach(() => {
      mockTiles.mockClear()
      mockArea.mockReturnValue(
        areaState({
          isPending: false,
          data: {
            ...FAQOUS,
            categories: [
              { slug: 'pharmacy', count: 3 },
              { slug: 'clinic', count: 2 },
            ],
          },
        }),
      )
      mockBrowse.mockReturnValue(pending)
    })

    it('features doctors by day (the doctors-card hour rule)', () => {
      mockDaytime.mockReturnValue(true)
      renderUi(<HomeScreen />)
      expect(mockTiles.mock.calls[0][0].featured).toBe('doctors')
    })

    it('features nothing by day when no category has doctors', () => {
      mockDaytime.mockReturnValue(true)
      mockDoctors.on = false
      renderUi(<HomeScreen />)
      mockDoctors.on = true
      expect(mockTiles.mock.calls[0][0].featured).toBeUndefined()
    })

    it('features pharmacies at night', () => {
      mockDaytime.mockReturnValue(false)
      renderUi(<HomeScreen />)
      expect(mockTiles.mock.calls[0][0].featured).toBe('pharmacy')
    })

    it('pads the content bottom for the floating tab bar', () => {
      renderUi(<HomeScreen />)
      const style = StyleSheet.flatten(
        screen.UNSAFE_getByType(ScrollView).props.contentContainerStyle,
      )
      expect(style.paddingBottom).toBeGreaterThan(60)
    })
  })
})
