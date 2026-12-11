import { screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import CategoryScreen from '../category/[type]'

const mockBrowse = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ type: 'pharmacy' }),
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useBrowse', () => ({
  useBrowse: () => mockBrowse(),
  flattenBrowse: (d: { items: unknown[]; total: number; usedLocation: boolean }) => d,
}))

const result = (total: number) => ({
  data: { items: [], total, usedLocation: true },
  isPending: false,
  isError: false,
  isRefetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  refetch: jest.fn(),
  fetchNextPage: jest.fn(),
})

describe('CategoryScreen', () => {
  it('shows the plural title with the real count', () => {
    mockBrowse.mockReturnValue(result(37))
    renderUi(<CategoryScreen />)
    expect(screen.getByText('صيدليات')).toBeTruthy()
    expect(screen.getByLabelText('37 مكان')).toBeTruthy()
  })

  it('hides the count while there are no places', () => {
    mockBrowse.mockReturnValue(result(0))
    renderUi(<CategoryScreen />)
    expect(screen.queryByLabelText('0 مكان')).toBeNull()
  })
})
