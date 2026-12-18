import { screen } from '@testing-library/react-native'
import { PlaceType } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { restaurant } from '@/components/restaurants/__tests__/fixtures'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { trackEvent } from '@/lib/usage'
import PlaceDetailScreen from '../[id]'

const mockUsePlace = jest.fn()
const mockParams: { current: { id: string; from?: string } } = {
  current: { id: 'r1' },
}

jest.mock('react-native-reanimated', () =>
  require('@/components/restaurants/__tests__/reanimatedMock').reanimatedMock(),
)
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => mockParams.current,
  useIsFocused: () => true,
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/usePlaces', () => ({ usePlace: () => mockUsePlace() }))
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => jest.requireActual('@/lib/categories').BUILTIN_CATEGORIES,
}))
jest.mock('@/hooks/usePlaceActions', () => ({
  useSavePlace: () => ({ mutate: jest.fn() }),
}))
jest.mock('@/components/doctors/PlaceDoctors', () => ({
  PlaceDoctors: () => null,
}))
jest.mock('@/components/owner/ClaimThisPlace', () => ({
  ClaimThisPlace: () => null,
}))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))

const loaded = (data: unknown) => ({
  data,
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
})
const pharmacy = () => {
  const category = BUILTIN_CATEGORIES.find((c) => c.slug === 'pharmacy')!
  return restaurant({
    id: 'p1',
    type: PlaceType.PHARMACY,
    category,
    categoryId: category.id,
    name: 'صيدلية النور',
    nameAr: 'صيدلية النور',
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockParams.current = { id: 'r1' }
})

describe('place route', () => {
  it('a restaurant renders the shared place page (not Ember), and counts one PLACE_VIEW', () => {
    mockUsePlace.mockReturnValue(loaded(restaurant()))
    renderUi(<PlaceDetailScreen />)
    expect(screen.queryByTestId('ember-screen')).toBeNull()
    expect(screen.getByTestId('place-top-row')).toBeTruthy()
    expect(screen.getByTestId('place-status-line')).toBeTruthy()
    expect(trackEvent).toHaveBeenCalledTimes(1)
    expect(trackEvent).toHaveBeenCalledWith('PLACE_VIEW', { placeId: 'r1' })
  })

  it('a category with no world of its own keeps the shared page', () => {
    const p = pharmacy()
    mockUsePlace.mockReturnValue(loaded({ ...p, category: { ...p.category, slug: 'dental' } }))
    renderUi(<PlaceDetailScreen />)
    expect(screen.queryByTestId('ember-screen')).toBeNull()
    expect(screen.getByTestId('place-top-row')).toBeTruthy()
    expect(screen.getByTestId('place-action-row')).toBeTruthy()
  })

  it('a pharmacy opens its own page: the status line and the call, no photo hero', () => {
    mockUsePlace.mockReturnValue(loaded({ ...pharmacy(), phone: '0100' }))
    renderUi(<PlaceDetailScreen />)
    expect(screen.getByTestId('place-status-line')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^اتصال بـ/ })).toBeTruthy()
    expect(screen.queryByTestId('place-cover-photo')).toBeNull()
    expect(trackEvent).toHaveBeenCalledTimes(1)
  })

  it('arriving from the restaurants list: loading renders inside Ember', () => {
    mockParams.current = { id: 'r1', from: 'restaurants' }
    mockUsePlace.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: jest.fn(),
    })
    renderUi(<PlaceDetailScreen />)
    expect(screen.getByTestId('ember-screen')).toBeTruthy()
    expect(screen.getByTestId('place-skeleton')).toBeTruthy()
  })

  it('?from=<slug> (the new form) frames loading in Ember too; an unknown slug has no frame', () => {
    mockUsePlace.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: jest.fn() })
    mockParams.current = { id: 'r1', from: 'restaurant' }
    const { unmount } = renderUi(<PlaceDetailScreen />)
    expect(screen.getByTestId('ember-screen')).toBeTruthy()
    unmount()
    mockParams.current = { id: 'r1', from: 'pharmacy' }
    renderUi(<PlaceDetailScreen />)
    expect(screen.queryByTestId('ember-screen')).toBeNull()
  })

  it('arriving from the restaurants list: the error state renders inside Ember', () => {
    mockParams.current = { id: 'r1', from: 'restaurants' }
    mockUsePlace.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: jest.fn(),
    })
    renderUi(<PlaceDetailScreen />)
    expect(screen.getByTestId('ember-screen')).toBeTruthy()
    expect(screen.getByText('تعذر تحميل المكان')).toBeTruthy()
  })

  it('without the param, loading stays in the app theme', () => {
    mockUsePlace.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: jest.fn(),
    })
    renderUi(<PlaceDetailScreen />)
    expect(screen.queryByTestId('ember-screen')).toBeNull()
    expect(screen.getByTestId('place-skeleton')).toBeTruthy()
  })
})
