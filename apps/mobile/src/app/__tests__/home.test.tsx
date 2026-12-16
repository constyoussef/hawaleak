import { ScrollView, StyleSheet } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import HomeScreen from '../(tabs)/index'

const mockArea = jest.fn()
const mockBrowse = jest.fn()

const mockPush = jest.fn()
const mockDaytime = jest.fn(() => true)
const mockDoctors = { on: true }
const mockChoose = jest.fn()

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
// The assistant entry reads GET /health through react-query; home itself has no provider here.
jest.mock('@/hooks/useAiAccess', () => ({
  useAiEntry: () => ({ visible: false, open: jest.fn() }),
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
jest.mock('@/hooks/useDoctors', () => ({
  ...jest.requireActual('@/hooks/useDoctors'),
  useDoctors: () => ({
    data: { pages: [{ items: [], total: 4, usedLocation: true }] },
    refetch: jest.fn(),
  }),
}))
jest.mock('@/components/doctors/DoctorsTodayCard', () => ({
  DoctorsTodayCard: () => null,
}))
jest.mock('@/components/places/NightPharmacyCard', () => ({
  NightPharmacyCard: () => null,
}))

const pending = {
  isPending: true,
  isError: false,
  data: undefined,
  refetch: jest.fn(),
}
const FAQOUS = {
  id: 'area_faqous',
  slug: 'faqous',
  nameAr: 'فاقوس',
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
  categories: [
    { slug: 'pharmacy', count: 3 },
    { slug: 'restaurant', count: 11 },
    { slug: 'clinic', count: 1 },
  ],
}
const areaState = (over: object) => ({
  ...pending,
  start: null,
  areas: [FAQOUS],
  ...over,
})

const SLOGAN = 'محتاج حاجة؟ هتلاقيها حواليك.'

describe('HomeScreen', () => {
  it('keeps the body visible when the entrance animation never advances', () => {
    const reanimated = jest.requireMock('react-native-reanimated')
    const real = reanimated.withTiming
    reanimated.withTiming = () => 0 // the shared value stays at its start
    try {
      mockArea.mockReturnValue(areaState({ isPending: false, data: FAQOUS }))
      mockBrowse.mockReturnValue(pending)
      renderUi(<HomeScreen />)
      const style = StyleSheet.flatten(
        screen.getByTestId('home-body').props.style,
      )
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
    expect(screen.getByRole('header', { name: SLOGAN })).toBeTruthy()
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
    expect(
      screen.getByText(/أقرب منطقة ليك فاقوس، على بعد حوالي 40 كم/),
    ).toBeTruthy()
    expect(screen.queryByRole('header', { name: SLOGAN })).toBeNull()
    fireEvent.press(screen.getByText('فاقوس'))
    expect(mockChoose).toHaveBeenCalledWith('faqous')
  })

  it('no position and several areas: asks the user to pick', () => {
    mockArea.mockReturnValue(
      areaState({
        isPending: false,
        start: { kind: 'pick' },
        areas: [
          FAQOUS,
          { ...FAQOUS, id: 'area_z', slug: 'zagazig', nameAr: 'الزقازيق' },
        ],
      }),
    )
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByText('اختار منطقتك')).toBeTruthy()
    expect(screen.getByText('الزقازيق')).toBeTruthy()
  })

  describe('all categories', () => {
    beforeEach(() => {
      mockArea.mockReturnValue(areaState({ isPending: false, data: FAQOUS }))
      mockBrowse.mockReturnValue(pending)
      mockDaytime.mockReturnValue(true)
    })

    it('the slogan is the one header, the old question is gone, search has the new hint', () => {
      renderUi(<HomeScreen />)
      expect(screen.getAllByRole('header', { name: SLOGAN })).toHaveLength(1)
      expect(screen.queryByText('محتاج إيه؟')).toBeNull()
      expect(screen.getByLabelText('ابحث').props.accessibilityHint).toBe(
        'دوا، أكل، دكتور، حلاق…',
      )
    })

    it('shows every active category with its real count, plural-correct', () => {
      renderUi(<HomeScreen />)
      expect(screen.getByLabelText('صيدليات، 3 أماكن')).toBeTruthy()
      expect(screen.getByLabelText('مطاعم، 11 مكان')).toBeTruthy()
      expect(screen.getByLabelText('عيادات، مكان واحد')).toBeTruthy()
      expect(screen.getByLabelText('دكاترة، 4 دكاترة')).toBeTruthy()
    })

    it('keeps categories with no places, calmer, saying they are coming', () => {
      renderUi(<HomeScreen />)
      for (const label of ['كافيهات', 'حلاقين', 'جيم']) {
        expect(screen.getByLabelText(`${label}، جاي قريب`)).toBeTruthy()
      }
    })

    it('an empty category still opens its world', () => {
      renderUi(<HomeScreen />)
      fireEvent.press(screen.getByLabelText('كافيهات، جاي قريب'))
      expect(mockPush).toHaveBeenCalledWith('/category/cafe')
      fireEvent.press(screen.getByLabelText('دكاترة، 4 دكاترة'))
      expect(mockPush).toHaveBeenCalledWith('/doctors')
    })

    it('leads with doctors by day and pharmacies at night, both of which have places here', () => {
      const { unmount } = renderUi(<HomeScreen />)
      expect(screen.getByText('الأنسب دلوقتي، بالنهار')).toBeTruthy()
      unmount()
      mockDaytime.mockReturnValue(false)
      renderUi(<HomeScreen />)
      expect(screen.getByText('الأنسب دلوقتي، بالليل')).toBeTruthy()
    })

    it('never leads with a category that has no places, and groups the empty ones under a quiet heading', () => {
      mockDaytime.mockReturnValue(false)
      mockArea.mockReturnValue(
        areaState({
          isPending: false,
          data: { ...FAQOUS, categories: [{ slug: 'restaurant', count: 3 }] },
        }),
      )
      renderUi(<HomeScreen />)
      expect(screen.queryByText('الأنسب دلوقتي، بالليل')).toBeNull()
      expect(screen.getByText('جاي قريب في منطقتك')).toBeTruthy()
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
