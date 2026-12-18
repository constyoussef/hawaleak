import { fireEvent } from '@testing-library/react-native'
import { inLocale } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useRecentSearchStore } from '@/store/useRecentSearchStore'
import { QuickFilters } from '../QuickFilters'
import { RecentSearchChips } from '../RecentSearchChips'
import { DeliveryStrip } from '../DeliveryStrip'
import { AskAroundCard } from '../AskAroundCard'
import { CategoryChips } from '../CategoryChips'
import { NightPharmaciesCard } from '../NightPharmaciesCard'

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const mockBrowse = jest.fn()
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))
const mockAi = { visible: true, open: jest.fn() }
jest.mock('@/hooks/useAiAccess', () => ({ useAiEntry: () => mockAi }))
const mockNight = jest.fn()
jest.mock('@/lib/format', () => ({
  ...jest.requireActual('@/lib/format'),
  isNightInCairo: () => mockNight(),
}))
jest.mock('@/components/home/MiniPlaceCard', () => {
  const { Text } = require('react-native')
  return { MiniPlaceCard: ({ place }: { place: { id: string } }) => <Text>{place.id}</Text> }
})

const place = (id: string, extra: object = {}) => ({
  id,
  name: `Pharmacy ${id}`,
  nameAr: null,
  district: null,
  distanceKm: 0.4,
  isOpen24Hours: false,
  hasDelivery: true,
  openStatus: { openNow: true, closesAt: '2027-01-10T00:00:00Z' },
  ...extra,
})
const browse = (items: object[]) => ({ data: { pages: [{ items, total: items.length, usedLocation: true }] } })

beforeEach(() => {
  mockPush.mockClear()
  mockAi.open.mockClear()
  mockAi.visible = true
  mockNight.mockReturnValue(true)
  useRecentSearchStore.setState({ recent: [] })
})

describe('QuickFilters', () => {
  it('opens the search list with the matching filter', () => {
    const { getByText } = renderUi(inLocale('ar', <QuickFilters />))
    fireEvent.press(getByText('فاتح دلوقتي'))
    fireEvent.press(getByText('بيوصّل'))
    fireEvent.press(getByText('24 ساعة'))
    expect(mockPush.mock.calls.map((c) => c[0])).toEqual([
      '/search?openNow=1',
      '/search?delivery=1',
      '/search?open24h=1',
    ])
  })

  it('speaks English', () => {
    const { getByText } = renderUi(inLocale('en', <QuickFilters />))
    expect(getByText('Open now')).toBeTruthy()
    expect(getByText('Delivers')).toBeTruthy()
    expect(getByText('Open 24h')).toBeTruthy()
  })
})

describe('CategoryChips', () => {
  const item = (key: string, count: number) =>
    ({ key, label: key, icon: 'medkit-outline', colorKey: 'teal', count, caption: '', onPress: jest.fn() }) as never
  it('renders one chip per item and presses through, empty ones included', () => {
    const items = [item('a', 3), item('b', 0)]
    const { getByText } = renderUi(inLocale('ar', <CategoryChips items={items} margin={16} />))
    fireEvent.press(getByText('b'))
    expect((items[1] as { onPress: jest.Mock }).onPress).toHaveBeenCalled()
    expect(getByText('a')).toBeTruthy()
  })
})

describe('RecentSearchChips', () => {
  it('renders nothing with no searches', () => {
    const { queryByTestId } = renderUi(inLocale('ar', <RecentSearchChips margin={16} />))
    expect(queryByTestId('home-recent')).toBeNull()
  })

  it('runs a search on tap and clears on request', () => {
    useRecentSearchStore.setState({ recent: ['بنادول', 'حلاق'] })
    const { getByText, queryByTestId } = renderUi(inLocale('ar', <RecentSearchChips margin={16} />))
    fireEvent.press(getByText('بنادول'))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/search', params: { q: 'بنادول' } })
    fireEvent.press(getByText('مسح'))
    expect(useRecentSearchStore.getState().recent).toEqual([])
    expect(queryByTestId('home-recent')).toBeNull()
  })
})

describe('DeliveryStrip', () => {
  it('hides with fewer than 3 places', () => {
    mockBrowse.mockReturnValue(browse([place('1'), place('2')]))
    const { queryByTestId } = renderUi(inLocale('ar', <DeliveryStrip margin={16} enabled />))
    expect(queryByTestId('home-delivery-strip')).toBeNull()
  })

  it('shows 3 or more', () => {
    mockBrowse.mockReturnValue(browse([place('1'), place('2'), place('3')]))
    const { getByText } = renderUi(inLocale('ar', <DeliveryStrip margin={16} enabled />))
    expect(getByText('بيوصّلوا لحد عندك')).toBeTruthy()
    expect(getByText('3')).toBeTruthy()
  })
})

describe('AskAroundCard', () => {
  it('opens the assistant pre-filled with the tapped example', () => {
    const { getByText } = renderUi(inLocale('en', <AskAroundCard />))
    fireEvent.press(getByText('Nearest pharmacy open now'))
    expect(mockAi.open).toHaveBeenCalledWith('Nearest pharmacy open now')
  })

  it('renders nothing when the assistant is off', () => {
    mockAi.visible = false
    const { queryByTestId } = renderUi(inLocale('ar', <AskAroundCard />))
    expect(queryByTestId('home-ask-around')).toBeNull()
  })
})

describe('NightPharmaciesCard', () => {
  it('lists the open pharmacies with distance and closing time, and links to the open-now category', () => {
    mockBrowse.mockReturnValue(browse([place('1'), place('2', { openStatus: { openNow: true } })]))
    const { getByText, getAllByText } = renderUi(inLocale('en', <NightPharmaciesCard />))
    expect(getByText('Pharmacies open now')).toBeTruthy()
    expect(getByText('Pharmacy 1')).toBeTruthy()
    expect(getAllByText(/24 hours/).length).toBe(1)
    fireEvent.press(getByText('All open pharmacies'))
    expect(mockPush).toHaveBeenCalledWith('/category/pharmacy?openNow=1')
  })

  it('renders nothing when none is open', () => {
    mockBrowse.mockReturnValue(browse([]))
    const { queryByTestId } = renderUi(inLocale('ar', <NightPharmaciesCard />))
    expect(queryByTestId('home-night-card')).toBeNull()
  })

  it('does not fetch by day', () => {
    mockNight.mockReturnValue(false)
    mockBrowse.mockReturnValue(browse([]))
    renderUi(inLocale('ar', <NightPharmaciesCard />))
    expect(mockBrowse).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'pharmacy', openNow: true }), { enabled: false })
  })
})
