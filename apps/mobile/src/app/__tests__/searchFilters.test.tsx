import { screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import SearchScreen from '../search'

const mockParams: Record<string, string> = {}
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
jest.mock('@/hooks/useArea', () => ({ useArea: () => ({ data: { id: 'a1' } }) }))
jest.mock('@/hooks/useCategories', () => ({ useCategories: () => [] }))
jest.mock('@/hooks/useSearchTracking', () => ({
  ...jest.requireActual('@/hooks/useSearchTracking'),
  useSearchTracking: () => undefined,
}))
jest.mock('@/hooks/useAiAccess', () => ({ useAiEntry: () => ({ visible: false, open: jest.fn() }) }))
const mockBrowse = jest.fn()
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))
// A disabled TanStack v5 query is pending forever.
jest.mock('@/hooks/useDoctors', () => ({
  ...jest.requireActual('@/hooks/useDoctors'),
  useDoctors: () => ({ isPending: true, data: undefined }),
}))

describe('search opened from a home quick filter (no text)', () => {
  beforeEach(() => {
    mockParams.delivery = '1'
  })

  it('shows the result state, not the skeleton, while doctors stay disabled', () => {
    mockBrowse.mockReturnValue({
      isPending: false,
      isError: false,
      data: { pages: [{ items: [], total: 0, usedLocation: false }] },
      refetch: jest.fn(),
    })
    renderUi(<SearchScreen />)
    expect(screen.queryByTestId('search-skeleton')).toBeNull()
    expect(screen.getByText('مفيش أماكن بالفلاتر دي')).toBeTruthy()
    expect(mockBrowse).toHaveBeenCalledWith(
      expect.objectContaining({ delivery: true, q: '' }),
      { enabled: true },
    )
  })
})
