import { screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import CategoryScreen from '../category/[type]'

const mockParams: { current: { type: string; openNow?: string } } = {
  current: { type: 'restaurant' },
}
const mockBrowse = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams.current,
  useIsFocused: () => true,
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
  MaterialCommunityIcons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({
  useArea: () => ({
    data: {
      nameAr: 'فاقوس',
      categories: ['pharmacy', 'restaurant', 'clinic', 'cafe', 'barbershop', 'gym'].map((slug) => ({ slug, count: 4 })),
    },
  }),
}))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))
jest.mock('@/hooks/useDoctors', () => ({
  ...jest.requireActual('@/hooks/useDoctors'),
  useDoctors: () => ({ data: { pages: [{ items: [], total: 0, usedLocation: true }] }, isPending: false, isError: false }),
}))

const result = {
  data: { pages: [{ items: [], total: 12, usedLocation: true }] },
  isPending: false,
  isError: false,
  isRefetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  refetch: jest.fn(),
  fetchNextPage: jest.fn(),
}

beforeEach(() => mockBrowse.mockReturnValue(result))

const open = (type: string) => {
  mockParams.current = { type }
  return renderUi(<CategoryScreen />)
}

describe('category route: every category opens its own world', () => {
  it('restaurants get Ember (by slug and by the old RESTAURANT type)', () => {
    const { unmount } = open('restaurant')
    expect(screen.getByTestId('ember-screen')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'مطاعم، نفسك في إيه النهارده؟' })).toBeTruthy()
    unmount()
    open('RESTAURANT')
    expect(screen.getByTestId('ember-screen')).toBeTruthy()
  })

  it('pharmacies get "محتاج دوا؟", not Ember', () => {
    open('pharmacy')
    expect(screen.queryByTestId('ember-screen')).toBeNull()
    expect(screen.getByRole('header', { name: /محتاج دوا|صيدلية فاتحة دلوقتي/ })).toBeTruthy()
  })

  it('clinics get "عايز تكشف؟"', () => {
    open('clinic')
    expect(screen.getByRole('header', { name: 'عايز تكشف؟' })).toBeTruthy()
  })

  it('cafe, barbershop and gym each have their own world', () => {
    for (const [type, title] of [
      ['cafe', 'عايز تقعد فين؟'],
      ['barbershop', 'عايز تظبّط شعرك؟'],
      ['gym', 'جاهز تتمرن؟'],
    ]) {
      const { unmount } = open(type)
      expect(screen.queryByTestId('ember-screen')).toBeNull()
      expect(screen.getByRole('header', { name: title })).toBeTruthy()
      unmount()
    }
    open('gym')
    expect(screen.getByTestId('gym-screen')).toBeTruthy()
  })

  it('an unknown category still says so', () => {
    open('nope')
    expect(screen.getByText('النوع ده مش موجود.')).toBeTruthy()
  })
})
