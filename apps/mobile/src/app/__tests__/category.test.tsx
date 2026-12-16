import { fireEvent, screen } from '@testing-library/react-native'
import type { Category } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { GenericWorld } from '@/components/worlds/generic/GenericWorld'
import { BUILTIN_CATEGORIES } from '@/lib/categories'

const mockBrowse = jest.fn()
const mockPush = jest.fn()
const mockArea: { data: { nameAr: string; categories: { slug: string; count: number }[] } } = {
  data: { nameAr: 'فاقوس', categories: [{ slug: 'lab', count: 5 }] },
}

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea }))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))

/** A category the app has never heard of: all of it comes from data. */
const lab: Category = {
  ...BUILTIN_CATEGORIES[0],
  id: 'cat_lab',
  slug: 'lab',
  nameAr: 'معمل',
  pluralAr: 'معامل',
  icon: 'flask',
  colorKey: 'cyan',
  legacyType: null,
  attributes: [
    { key: 'homeVisit', type: 'BOOL', labelAr: 'زيارة منزلية', labelEn: 'Home visit', options: [], unit: null, filterable: true, showOnCard: false, sort: 1 },
    { key: 'notes', type: 'TEXT', labelAr: 'ملاحظات', labelEn: 'Notes', options: [], unit: null, filterable: false, showOnCard: false, sort: 2 },
  ],
}

const result = (items: unknown[], total = items.length) => ({
  data: { pages: [{ items, total, usedLocation: true }] },
  isPending: false,
  isError: false,
  isRefetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  refetch: jest.fn(),
  fetchNextPage: jest.fn(),
})
const lastParams = () => mockBrowse.mock.calls[mockBrowse.mock.calls.length - 1][0]

beforeEach(() => {
  jest.clearAllMocks()
  mockArea.data = { nameAr: 'فاقوس', categories: [{ slug: 'lab', count: 5 }] }
  mockBrowse.mockReturnValue(result([], 5))
})

describe('GenericWorld', () => {
  it('headlines the category by its own name and shows the real count', () => {
    renderUi(<GenericWorld category={lab} />)
    expect(screen.getByRole('header', { name: 'معامل' })).toBeTruthy()
    expect(screen.getByText('5 أماكن')).toBeTruthy()
  })

  it('offers only filterable fields as filters, read from the definitions', () => {
    renderUi(<GenericWorld category={lab} />)
    expect(screen.getByText('زيارة منزلية')).toBeTruthy()
    expect(screen.queryByText('ملاحظات')).toBeNull()
    fireEvent.press(screen.getByText('زيارة منزلية'))
    expect(lastParams().attrs).toEqual({ homeVisit: 'true' })
  })

  it('sends the category slug and starts on "open now"', () => {
    renderUi(<GenericWorld category={lab} />)
    expect(lastParams().category).toBe('lab')
    expect(lastParams().openNow).toBe(true)
  })

  it('a category with no places in the area says we are collecting them and offers search', () => {
    mockArea.data = { nameAr: 'فاقوس', categories: [] }
    renderUi(<GenericWorld category={lab} />)
    expect(screen.getByText('لسه بنجمع المعامل في فاقوس')).toBeTruthy()
    fireEvent.press(screen.getByText('ابحث'))
    expect(mockPush).toHaveBeenCalledWith('/search')
    fireEvent.press(screen.getByText('فاتح دلوقتي'))
    expect(mockPush).toHaveBeenCalledWith('/')
  })

  it('shows the error with a retry, not an empty list', () => {
    const retry = jest.fn()
    mockBrowse.mockReturnValue({ ...result([]), isError: true, data: undefined, refetch: retry })
    renderUi(<GenericWorld category={lab} />)
    fireEvent.press(screen.getByText('إعادة المحاولة'))
    expect(retry).toHaveBeenCalled()
  })
})
