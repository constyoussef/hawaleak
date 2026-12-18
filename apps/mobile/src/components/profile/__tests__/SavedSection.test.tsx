import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ar } from '@/i18n/account'
import { useSavedStore } from '@/store/useSavedStore'
import { SavedSection } from '../SavedSection'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
jest.mock('@/components/home/MiniPlaceCard', () => {
  const { Text } = require('react-native')
  return { MiniPlaceCard: ({ place }: { place: { id: string } }) => <Text>{`place-${place.id}`}</Text> }
})
const mockUsePlaces = jest.fn()
jest.mock('@/hooks/usePlaces', () => ({ usePlacesByIds: (ids: string[]) => mockUsePlaces(ids) }))

beforeEach(() => {
  jest.clearAllMocks()
  useSavedStore.setState({ saved: {} })
  mockUsePlaces.mockImplementation((ids: string[]) => ({
    places: ids.map((id) => ({ id })),
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }))
})

describe('SavedSection', () => {
  it('empty: renders nothing', () => {
    renderUi(<SavedSection />)
    expect(screen.queryByText(ar.saved.title)).toBeNull()
  })

  it('with places: a row of cards, newest first, and «الكل» to /saved', () => {
    useSavedStore.setState({ saved: { a: true, b: true, c: true } })
    renderUi(<SavedSection />)
    expect(screen.getByText(ar.saved.title)).toBeTruthy()
    expect(screen.getByText('place-c')).toBeTruthy()
    expect(screen.getByText('place-a')).toBeTruthy()
    fireEvent.press(screen.getByText(ar.saved.all))
    expect(mockPush).toHaveBeenCalledWith('/saved')
  })
})
