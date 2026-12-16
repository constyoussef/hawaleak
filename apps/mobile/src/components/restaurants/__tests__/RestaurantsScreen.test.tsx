import * as RN from 'react-native'
import { FlatList, Image } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import type { PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace } from '@/lib/contact'
import { RestaurantsScreen } from '../RestaurantsScreen'
import { EMBER } from '@/theme'
import { useThemeStore } from '@/store/useThemeStore'
import { restaurant, restaurantCategory } from './fixtures'

const mockBrowse = jest.fn()
const mockPush = jest.fn()
const mockBack = jest.fn()
const mockArea: { data: { nameAr: string } | undefined } = { data: { nameAr: 'فاقوس' } }

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useIsFocused: () => true,
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign((props: object) => require('react').createElement('Icon', props), { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea }))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...args: unknown[]) => mockBrowse(...args),
}))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn() }))

const OPEN = { openNow: true, closesAt: new Date(Date.now() + 5 * 3600_000).toISOString() }
const CLOSED = { openNow: false }

function result(items: PublicPlace[], over: Record<string, unknown> = {}) {
  return {
    data: { pages: [{ items, total: items.length, usedLocation: true, page: 1, hasMore: false }] },
    isPending: false,
    isError: false,
    isRefetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    refetch: jest.fn(),
    fetchNextPage: jest.fn(),
    ...over,
  }
}

const lastParams = () => mockBrowse.mock.calls[mockBrowse.mock.calls.length - 1][0]
const renderList = (openNowParam?: string) =>
  renderUi(<RestaurantsScreen category={restaurantCategory} openNowParam={openNowParam} />)

beforeEach(() => {
  jest.clearAllMocks()
  mockArea.data = { nameAr: 'فاقوس' }
  mockBrowse.mockReturnValue(result([restaurant()]))
})

describe('restaurants list header', () => {
  it('has one accessible header, the real total, and no rating anywhere', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a' }), restaurant({ id: 'b' }), restaurant({ id: 'c' })]),
    )
    renderList()
    expect(screen.getByRole('header', { name: 'مطاعم، نفسك في إيه النهارده؟' })).toBeTruthy()
    expect(screen.getByText('3 أماكن')).toBeTruthy()
    expect(screen.queryByText(/4\.5/)).toBeNull()
    expect(screen.queryByLabelText(/4\.5/)).toBeNull()
  })

  it('hides the count at zero', () => {
    mockBrowse.mockReturnValue(result([]))
    renderList()
    expect(screen.queryByLabelText('0 مكان')).toBeNull()
  })

  it('the area pill pushes /areas and is hidden without an area name', () => {
    const { unmount } = renderList()
    fireEvent.press(screen.getByRole('button', { name: 'المنطقة: فاقوس' }))
    expect(mockPush).toHaveBeenCalledWith('/areas')
    unmount()
    mockArea.data = undefined
    renderList()
    expect(screen.queryByRole('button', { name: /المنطقة/ })).toBeNull()
  })

  it('the search pill opens /search and back goes back', () => {
    renderList()
    fireEvent.press(screen.getByRole('search', { name: 'دوّر على مطعم أو أكلة' }))
    expect(mockPush).toHaveBeenCalledWith('/search')
    fireEvent.press(screen.getByRole('button', { name: 'رجوع' }))
    expect(mockBack).toHaveBeenCalled()
  })
})

describe('theme', () => {
  it('header icons use Ember colours even when the app theme is light', () => {
    useThemeStore.setState({ preference: 'light' })
    renderList()
    const pin = screen.UNSAFE_getAllByProps({ name: 'location' })[0]
    expect(pin.props.color).toBe(EMBER.colors.brandText)
    const search = screen.UNSAFE_getAllByProps({ name: 'search' })[0]
    expect(search.props.color).toBe(EMBER.colors.ink2)
  })
})

describe('cuisine tiles and filter chips', () => {
  it('no cuisine tiles when the admin made the field not filterable', () => {
    const off = {
      ...restaurantCategory,
      attributes: restaurantCategory.attributes.map((d) => (d.key === 'cuisine' ? { ...d, filterable: false } : d)),
    }
    renderUi(<RestaurantsScreen category={off} />)
    expect(screen.queryByRole('button', { name: 'الكل' })).toBeNull()
  })


  it('shows الكل first, then one tile per option of the cuisine field', () => {
    renderList()
    const options = restaurantCategory.attributes.find((d) => d.key === 'cuisine')!.options
    expect(options.length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'الكل' }).props.accessibilityState.selected).toBe(true)
    for (const o of options) expect(screen.getByRole('button', { name: o.labelAr })).toBeTruthy()
  })

  it('picking a tile filters by the cuisine attribute; picking it again clears it', () => {
    renderList()
    fireEvent.press(screen.getByRole('button', { name: 'إيطالي' }))
    expect(lastParams().attrs).toEqual({ cuisine: 'italian' })
    expect(screen.getByRole('button', { name: 'إيطالي' }).props.accessibilityState.selected).toBe(true)
    expect(screen.getByRole('button', { name: 'الكل' }).props.accessibilityState.selected).toBe(false)
    fireEvent.press(screen.getByRole('button', { name: 'إيطالي' }))
    expect(lastParams().attrs).toEqual({})
    fireEvent.press(screen.getByRole('button', { name: 'مشويات' }))
    fireEvent.press(screen.getByRole('button', { name: 'الكل' }))
    expect(lastParams().attrs).toEqual({})
  })

  it('keeps the old query: open now on by default, category slug, delivery chip', () => {
    renderList()
    expect(lastParams()).toMatchObject({ category: 'restaurant', openNow: true, delivery: false, open24h: false })
    fireEvent.press(screen.getByRole('button', { name: 'بيوصّل' }))
    expect(lastParams().delivery).toBe(true)
  })

  it('?openNow=0 starts with open now off', () => {
    renderList('0')
    expect(lastParams().openNow).toBe(false)
  })

  it('shows the other filterable fields as chips, but not the cuisine options', () => {
    renderList()
    expect(screen.getByRole('button', { name: 'جلسات خارجية' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'جلسات خارجية' }))
    expect(lastParams().attrs).toEqual({ outdoorSeating: 'true' })
    // "إيطالي" exists once (the tile), never as a chip as well.
    expect(screen.getAllByRole('button', { name: 'إيطالي' })).toHaveLength(1)
  })
})

describe('featured restaurant', () => {
  const photo = 'https://x.test/a.jpg'

  it('features the first item only when it is open now and has a photo', () => {
    mockBrowse.mockReturnValue(
      result([
        restaurant({ id: 'a', coverImage: photo, openStatus: OPEN, phone: '01000000000' }),
        restaurant({ id: 'b' }),
      ]),
    )
    renderList()
    expect(screen.getByTestId('featured-restaurant')).toBeTruthy()
    expect(screen.getByText('الأقرب ليك وفاتح')).toBeTruthy()
    // not repeated in the grid
    expect(screen.queryByTestId('restaurant-card-a')).toBeNull()
    expect(screen.getByTestId('restaurant-card-b')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'اتصال بـ كشري الطيب' })).toBeTruthy()
  })

  it('says فاتح دلوقتي when the list was not sorted by position', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a', coverImage: photo })], {
        data: { pages: [{ items: [restaurant({ id: 'a', coverImage: photo })], total: 1, usedLocation: false }] },
      }),
    )
    renderList()
    expect(screen.getAllByText('فاتح دلوقتي').length).toBeGreaterThan(0)
    expect(screen.queryByText('الأقرب ليك وفاتح')).toBeNull()
  })

  it.each([
    ['no photo', { id: 'a', coverImage: null, openStatus: OPEN }],
    ['closed', { id: 'a', coverImage: photo, openStatus: CLOSED }],
    ['unknown hours', { id: 'a', coverImage: photo, openStatus: null }],
  ])('does not feature a restaurant with %s', (_name, over) => {
    mockBrowse.mockReturnValue(result([restaurant(over), restaurant({ id: 'b' })]))
    renderList()
    expect(screen.queryByTestId('featured-restaurant')).toBeNull()
    expect(screen.getByTestId('restaurant-card-a')).toBeTruthy()
    expect(screen.getByTestId('restaurant-card-b')).toBeTruthy()
  })

  it('does not feature the second item when the first does not qualify', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a' }), restaurant({ id: 'b', coverImage: photo, openStatus: OPEN })]),
    )
    renderList()
    expect(screen.queryByTestId('featured-restaurant')).toBeNull()
  })

  it('shows the menu button only with a menu; a link menu opens as a URL', () => {
    const linking = jest.spyOn(RN.Linking, 'openURL').mockResolvedValue(true)
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a', coverImage: photo, openStatus: OPEN, menuUrl: 'https://m.test/menu' })]),
    )
    const { unmount } = renderList()
    fireEvent.press(screen.getByRole('button', { name: /المنيو/ }))
    expect(linking).toHaveBeenCalledWith('https://m.test/menu')
    unmount()
    mockBrowse.mockReturnValue(result([restaurant({ id: 'a', coverImage: photo, openStatus: OPEN })]))
    renderList()
    expect(screen.queryByRole('button', { name: /المنيو/ })).toBeNull()
    linking.mockRestore()
  })

  it('an image menu opens the viewer', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a', coverImage: photo, openStatus: OPEN, menuUrl: 'https://m.test/menu.jpg' })]),
    )
    renderList()
    expect(screen.queryByTestId('menu-viewer')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: /المنيو/ }))
    expect(screen.getByTestId('menu-viewer')).toBeTruthy()
  })

  it('tapping the card opens the place from the restaurants list', () => {
    mockBrowse.mockReturnValue(result([restaurant({ id: 'a', coverImage: photo, openStatus: OPEN })]))
    renderList()
    fireEvent.press(screen.getByRole('button', { name: /كشري الطيب، فاتح دلوقتي/ }))
    expect(mockPush).toHaveBeenCalledWith('/place/a?from=restaurant')
  })
})

describe('restaurant cards', () => {
  it('shows name, status, distance, price band; never the rating', () => {
    mockBrowse.mockReturnValue(
      result([
        restaurant({ distanceKm: 0.4, attributes: { mealPrice: 'from100to200' }, rating: 4.5 }),
      ]),
    )
    renderList()
    expect(screen.getByText('كشري الطيب')).toBeTruthy()
    expect(screen.getByLabelText('400 م')).toBeTruthy()
    expect(screen.getByText('100-200ج')).toBeTruthy()
    expect(screen.queryByText(/4\.5/)).toBeNull()
  })

  it('opens the place and calls without nesting the call button in the card button', () => {
    mockBrowse.mockReturnValue(result([restaurant({ phone: '01000000000' })]))
    renderList()
    fireEvent.press(screen.getByRole('button', { name: /كشري الطيب، فاتح دلوقتي/ }))
    expect(mockPush).toHaveBeenCalledWith('/place/r1?from=restaurant')
    fireEvent.press(screen.getByRole('button', { name: 'اتصال بـ كشري الطيب' }))
    expect(callPlace).toHaveBeenCalledWith('01000000000', 'r1')
  })

  it('has no call button without a phone', () => {
    renderList()
    expect(screen.queryByRole('button', { name: /اتصال/ })).toBeNull()
  })

  it('shows a cuisine panel without a photo, and falls back when the photo fails', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a' }), restaurant({ id: 'b', coverImage: 'https://x.test/b.jpg' })]),
    )
    renderList()
    expect(screen.getAllByTestId('restaurant-card-fallback')).toHaveLength(1)
    fireEvent(screen.getByTestId('restaurant-card-b').findByType(Image), 'error')
    expect(screen.getAllByTestId('restaurant-card-fallback')).toHaveLength(2)
  })

  it('dims the photo of a closed place but keeps its text', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a', coverImage: 'https://x.test/a.jpg', openStatus: CLOSED })]),
    )
    renderList()
    expect(screen.getByTestId('restaurant-card-dim')).toBeTruthy()
    expect(screen.getByText('كشري الطيب')).toBeTruthy()
    expect(screen.getByText('مقفول')).toBeTruthy()
  })
})

describe('layout and states', () => {
  const dims = (width: number, fontScale: number) =>
    jest.spyOn(RN.Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 3, fontScale })

  afterEach(() => jest.restoreAllMocks())

  it('two columns normally, one at font scale 1.3 or a narrow screen', () => {
    dims(390, 1)
    const { unmount } = renderList()
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(2)
    unmount()
    dims(390, 1.3)
    const second = renderList()
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(1)
    second.unmount()
    dims(320, 1)
    renderList()
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(1)
  })

  it('shows a skeleton while loading', () => {
    mockBrowse.mockReturnValue({ ...result([]), data: undefined, isPending: true })
    renderList()
    expect(screen.getByTestId('restaurants-skeleton')).toBeTruthy()
  })

  it('shows the error state with a retry', () => {
    const refetch = jest.fn()
    mockBrowse.mockReturnValue({ ...result([]), data: undefined, isError: true, refetch })
    renderList()
    fireEvent.press(screen.getByText('إعادة المحاولة'))
    expect(refetch).toHaveBeenCalled()
  })

  it('shows the empty state, and its action clears the filters', () => {
    mockBrowse.mockReturnValue(result([]))
    renderList()
    expect(screen.getByText('مفيش مطاعم مطابقة')).toBeTruthy()
    fireEvent.press(screen.getByText('شيل الفلاتر'))
    expect(lastParams()).toMatchObject({ openNow: false, delivery: false, attrs: {} })
  })

  it('a single featured result does not show the empty state or the grid title', () => {
    mockBrowse.mockReturnValue(
      result([restaurant({ id: 'a', coverImage: 'https://x.test/a.jpg', openStatus: OPEN })]),
    )
    renderList()
    expect(screen.queryByText('مفيش مطاعم مطابقة')).toBeNull()
    expect(screen.queryByText('حواليك')).toBeNull()
  })

  it('titles the grid حواليك when there are cards under it', () => {
    renderList()
    expect(screen.getByText('حواليك')).toBeTruthy()
  })
})
