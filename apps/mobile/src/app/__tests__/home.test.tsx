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
jest.mock('react-native/Libraries/Linking/Linking', () => ({ openSettings: jest.fn(), addEventListener: jest.fn() }))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({
  useArea: () => mockArea(),
  useAreaStartup: () => undefined,
}))
const mockRequest = jest.fn()
const mockLocation = { status: 'undetermined', canAskAgain: true }
jest.mock('@/hooks/useUserLocation', () => ({
  useUserLocation: () => ({
    location: null,
    resolved: true,
    status: mockLocation.status,
    canAskAgain: mockLocation.canAskAgain,
    request: mockRequest,
  }),
}))
const mockSaved = { places: [] as { id: string; name: string; nameAr: string | null }[] }
jest.mock('@/hooks/usePlaces', () => ({
  ...jest.requireActual('@/hooks/usePlaces'),
  usePlacesByIds: () => ({ places: mockSaved.places, isLoading: false, isError: false, refetch: jest.fn() }),
}))
jest.mock('@/store/useSavedStore', () => ({
  useSavedStore: (sel: (s: { saved: Record<string, true> }) => unknown) =>
    sel({ saved: Object.fromEntries(mockSaved.places.map((p) => [p.id, true])) }),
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
jest.mock('@/hooks/useAiAccess', () => ({
  useAiEntry: () => ({ visible: true, open: jest.fn() }),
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

    it('has no slogan hero and no AI card; search carries the hint', () => {
      renderUi(<HomeScreen />)
      expect(screen.queryByText('محتاج حاجة؟')).toBeNull()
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

    it('renders one chip row with all categories, including zero-count ones', () => {
      mockArea.mockReturnValue(
        areaState({
          isPending: false,
          data: { ...FAQOUS, categories: [{ slug: 'restaurant', count: 3 }] },
        }),
      )
      renderUi(<HomeScreen />)
      expect(screen.getByTestId('home-category-chips')).toBeTruthy()
      for (const label of ['صيدليات', 'مطاعم', 'عيادات', 'كافيهات', 'حلاقين', 'جيم']) {
        expect(screen.getByLabelText(new RegExp(`^${label}`))).toBeTruthy()
      }
    })

    it('puts the contextual card after the open-now section', () => {
      const ctx = jest.requireMock('@/components/doctors/DoctorsTodayCard')
      ctx.DoctorsTodayCard = () => {
        const { Text } = jest.requireActual('react-native')
        return <Text>ctx-card</Text>
      }
      renderUi(<HomeScreen />)
      const order = screen.getByTestId('home-body').findAll(
        (n) => n.props.testID === 'home-open-skeleton' || n.props.children === 'ctx-card',
      )
      expect(order[0].props.testID).toBe('home-open-skeleton')
      expect(order[order.length - 1].props.children).toBe('ctx-card')
    })

    describe('location row', () => {
      it('asks in context when location is not granted, and calls request', () => {
        mockLocation.status = 'undetermined'
        mockLocation.canAskAgain = true
        renderUi(<HomeScreen />)
        expect(screen.getByText('شغّل الموقع عشان تشوف الأقرب ليك')).toBeTruthy()
        fireEvent.press(screen.getByLabelText('شغّل'))
        expect(mockRequest).toHaveBeenCalledTimes(1)
      })

      it('offers Settings when the system will not ask again', () => {
        mockLocation.status = 'denied'
        mockLocation.canAskAgain = false
        renderUi(<HomeScreen />)
        expect(screen.getByLabelText('الإعدادات')).toBeTruthy()
        expect(screen.queryByLabelText('شغّل')).toBeNull()
      })

      it('is hidden once granted', () => {
        mockLocation.status = 'granted'
        renderUi(<HomeScreen />)
        expect(screen.queryByTestId('home-location-row')).toBeNull()
      })
    })

    describe('saved strip', () => {
      afterEach(() => {
        mockSaved.places = []
      })

      it('shows saved places and opens them, with an All action to /saved', () => {
        mockSaved.places = [{ id: 'p1', name: 'Sun Pharmacy', nameAr: 'صيدلية الشمس' }]
        renderUi(<HomeScreen />)
        expect(screen.getByText('اللي حفظته')).toBeTruthy()
        fireEvent.press(screen.getByLabelText(/^صيدلية الشمس/))
        expect(mockPush).toHaveBeenCalledWith('/place/p1')
        fireEvent.press(screen.getAllByText('الكل')[0])
        expect(mockPush).toHaveBeenCalledWith('/saved')
      })

      it('renders nothing when nothing is saved', () => {
        renderUi(<HomeScreen />)
        expect(screen.queryByText('اللي حفظته')).toBeNull()
      })
    })

    it('has the three quick filters, which open the filtered search', () => {
      renderUi(<HomeScreen />)
      fireEvent.press(screen.getByText('بيوصّل'))
      expect(mockPush).toHaveBeenCalledWith('/search?delivery=1')
    })

    it('has no "everything around you" title', () => {
      renderUi(<HomeScreen />)
      expect(screen.queryByText('كل اللي حواليك')).toBeNull()
    })

    it('shows the Ask Around card at the end of the page', () => {
      renderUi(<HomeScreen />)
      expect(screen.getByTestId('home-ask-around')).toBeTruthy()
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
