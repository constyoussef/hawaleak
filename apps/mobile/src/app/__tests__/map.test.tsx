import { Linking, StyleSheet } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { openDirections } from '@/lib/directions'
import { resetMapLocationAsk } from '@/components/map/MapLocationPill'
import MapScreen from '../(tabs)/map'

const mockPush = jest.fn()
const mockNearby = jest.fn()
const mockHasMap = jest.fn()
const mockSave = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
const mockInBounds = jest.fn()
const mockNearbyArgs = jest.fn()
jest.mock('@/hooks/usePlaces', () => ({
  useNearbyPlaces: (args: unknown) => {
    mockNearbyArgs(args)
    return mockNearby()
  },
  useInBoundsPlaces: (region: unknown) => mockInBounds(region),
}))
const mockRequest = jest.fn()
const mockLoc = jest.fn()
jest.mock('@/hooks/useUserLocation', () => ({
  useUserLocation: () => mockLoc(),
}))
jest.mock('@/hooks/usePlaceActions', () => ({
  useSavePlace: () => ({ mutate: mockSave }),
}))
jest.mock('@/lib/directions', () => ({ openDirections: jest.fn() }))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn() }))
jest.mock('@/lib/mapbox', () => ({
  loadMapbox: () => (mockHasMap() ? {} : null),
  MAP_STYLE: { light: '', dark: '' },
}))
// Stand-in for the native map: one button per pin, plus the bare map.
jest.mock('@/components/map/PlacesMap', () => {
  const React = require('react')
  const { Pressable, Text, View } = require('react-native')
  return {
    PlacesMap: React.forwardRef(
      (
        props: {
          places: { id: string }[]
          onSelect: (id: string) => void
          onMapPress: () => void
        },
        _ref: unknown,
      ) =>
        React.createElement(
          View,
          { testID: 'places-map' },
          React.createElement(Pressable, { testID: 'bare-map', onPress: props.onMapPress }),
          ...props.places.map((p) =>
            React.createElement(
              Pressable,
              { key: p.id, testID: `pin-${p.id}`, onPress: () => props.onSelect(p.id) },
              React.createElement(Text, null, p.id),
            ),
          ),
        ),
    ),
  }
})

const place = (over: Partial<PublicPlace>): PublicPlace =>
  ({
    id: 'p',
    type: PlaceType.PHARMACY,
    name: 'Pharmacy',
    nameAr: 'صيدلية النور',
    phone: '01012345678',
    lat: 30.73,
    lng: 31.8,
    openStatus: { openNow: true },
    ...over,
  }) as unknown as PublicPlace

const grantedLoc = {
  location: { lat: 30.73, lng: 31.8 },
  resolved: true,
  status: 'granted',
  canAskAgain: true,
  request: mockRequest,
}
beforeEach(() => {
  resetMapLocationAsk()
  mockLoc.mockReturnValue(grantedLoc)
})

const pharmacy = place({ id: 'a' })
const clinic = place({
  id: 'b',
  type: PlaceType.CLINIC,
  nameAr: 'عيادة الشفاء',
  openStatus: { openNow: false },
})

const loaded = (places: PublicPlace[]) => ({
  places,
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
  hasLocation: true,
  truncated: false,
  tooWide: false,
})

describe('MapScreen with the map', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHasMap.mockReturnValue(true)
    mockNearby.mockReturnValue(loaded([pharmacy, clinic]))
    mockInBounds.mockReturnValue(loaded([pharmacy, clinic]))
  })

  it('has no dead header buttons; search opens the search screen', () => {
    renderUi(<MapScreen />)
    expect(screen.queryByLabelText('القائمة')).toBeNull()
    expect(screen.queryByLabelText('الإشعارات')).toBeNull()
    fireEvent.press(screen.getByLabelText('ابحث'))
    expect(mockPush).toHaveBeenCalledWith('/search')
  })

  it('shows no card until a pin is tapped, and closes on a map tap', () => {
    renderUi(<MapScreen />)
    expect(screen.queryByTestId('map-place-card')).toBeNull()
    fireEvent.press(screen.getByTestId('pin-a'))
    expect(screen.getByTestId('map-place-card')).toBeTruthy()
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    fireEvent.press(screen.getByTestId('bare-map'))
    expect(screen.queryByTestId('map-place-card')).toBeNull()
  })

  it('card actions: directions, details and save', () => {
    renderUi(<MapScreen />)
    fireEvent.press(screen.getByTestId('pin-a'))
    fireEvent.press(screen.getByText('الاتجاهات'))
    expect(openDirections).toHaveBeenCalledWith(pharmacy)
    fireEvent.press(screen.getByLabelText('التفاصيل'))
    expect(mockPush).toHaveBeenCalledWith('/place/a')
    fireEvent.press(screen.getByLabelText('حفظ'))
    expect(mockSave).toHaveBeenCalledWith({ id: 'a', on: true })
  })

  it('category chips come from the places present and filter the pins', () => {
    renderUi(<MapScreen />)
    expect(screen.getByText('صيدليات')).toBeTruthy()
    expect(screen.getByText('عيادات')).toBeTruthy()
    expect(screen.queryByText('مطاعم')).toBeNull()
    fireEvent.press(screen.getByText('عيادات'))
    expect(screen.queryByTestId('pin-a')).toBeNull()
    expect(screen.getByTestId('pin-b')).toBeTruthy()
  })

  it('open now with nothing open offers to clear the filters', () => {
    mockInBounds.mockReturnValue(loaded([clinic]))
    renderUi(<MapScreen />)
    fireEvent.press(screen.getByText('فاتح دلوقتي'))
    expect(screen.queryByTestId('pin-b')).toBeNull()
    fireEvent.press(screen.getByText('شيل الفلاتر'))
    expect(screen.getByTestId('pin-b')).toBeTruthy()
  })
})

describe('MapScreen map hints', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHasMap.mockReturnValue(true)
    mockNearby.mockReturnValue(loaded([]))
  })

  it('asks to zoom in when the view is too wide', () => {
    mockInBounds.mockReturnValue({ ...loaded([pharmacy]), tooWide: true })
    renderUi(<MapScreen />)
    expect(screen.getByText('قرّب الخريطة عشان تشوف الأماكن')).toBeTruthy()
    expect(screen.getByTestId('pin-a')).toBeTruthy()
  })

  it('hints at zooming closer when the results are truncated', () => {
    mockInBounds.mockReturnValue({ ...loaded([pharmacy]), truncated: true })
    renderUi(<MapScreen />)
    expect(screen.getByText(/قرّب أكتر/)).toBeTruthy()
  })

  it('shows no hint normally, and skips the nearby query while the map is on', () => {
    mockInBounds.mockReturnValue(loaded([pharmacy]))
    renderUi(<MapScreen />)
    expect(screen.queryByText(/قرّب/)).toBeNull()
    expect(mockNearbyArgs).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
  })
})

describe('MapScreen without the map (no token or native module)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHasMap.mockReturnValue(false)
    mockInBounds.mockReturnValue(loaded([]))
  })

  it('lists the same places instead', () => {
    mockNearby.mockReturnValue(loaded([pharmacy, clinic]))
    renderUi(<MapScreen />)
    expect(screen.queryByTestId('places-map')).toBeNull()
    expect(screen.getByTestId('map-list')).toBeTruthy()
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(screen.getByText('عيادة الشفاء')).toBeTruthy()
  })

  it('keeps the chip bar from growing (no gap above the list) and clears the tab bar', () => {
    mockNearby.mockReturnValue(loaded([pharmacy, clinic]))
    renderUi(<MapScreen />)
    expect(screen.getByTestId('map-filter-bar').props.style).toEqual(
      expect.objectContaining({ flexGrow: 0 }),
    )
    const content = StyleSheet.flatten(
      screen.getByTestId('map-list').props.contentContainerStyle,
    )
    expect(content.paddingBottom).toBeGreaterThan(0)
  })

  it('shows skeleton rows while loading', () => {
    mockNearby.mockReturnValue({ ...loaded([]), isLoading: true })
    renderUi(<MapScreen />)
    expect(screen.getByTestId('map-list-skeleton')).toBeTruthy()
  })

  it('shows an error with retry', () => {
    const refetch = jest.fn()
    mockNearby.mockReturnValue({ ...loaded([]), isError: true, refetch })
    renderUi(<MapScreen />)
    fireEvent.press(screen.getByText('إعادة المحاولة'))
    expect(refetch).toHaveBeenCalled()
  })
})

describe('MapScreen location', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHasMap.mockReturnValue(true)
    mockNearby.mockReturnValue(loaded([]))
    mockInBounds.mockReturnValue(loaded([]))
  })

  it('asks once on focus while undetermined, and shows the turn-on pill', () => {
    mockLoc.mockReturnValue({ ...grantedLoc, location: null, status: 'undetermined' })
    renderUi(<MapScreen />)
    expect(mockRequest).toHaveBeenCalledTimes(1)
    // A second mount in the same app run does not ask again.
    renderUi(<MapScreen />)
    expect(mockRequest).toHaveBeenCalledTimes(1)
    screen.unmount()
    renderUi(<MapScreen />)
    fireEvent.press(screen.getByTestId('map-location-pill'))
    expect(mockRequest).toHaveBeenCalledTimes(2)
  })

  it('does not ask when granted or denied, and shows no pill when granted', () => {
    renderUi(<MapScreen />)
    expect(mockRequest).not.toHaveBeenCalled()
    expect(screen.queryByTestId('map-location-pill')).toBeNull()
  })

  it('denied and cannot ask again: the pill opens Settings', () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
    mockLoc.mockReturnValue({
      ...grantedLoc,
      location: null,
      status: 'denied',
      canAskAgain: false,
    })
    renderUi(<MapScreen />)
    expect(mockRequest).not.toHaveBeenCalled()
    fireEvent.press(screen.getByLabelText('الإعدادات'))
    expect(open).toHaveBeenCalled()
    expect(mockRequest).not.toHaveBeenCalled()
  })
})
