import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { savedStrings as ar } from '@/i18n/saved'
import { useSavedStore } from '@/store/useSavedStore'
import { SavedSection } from '../SavedSection'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
jest.mock('@/components/home/OpenNowRow', () => {
  const { Text } = require('react-native')
  return { OpenNowRow: ({ place }: { place: { id: string } }) => <Text>{`place-${place.id}`}</Text> }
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
  it('empty: one quiet line, no see-all row', () => {
    renderUi(<SavedSection />)
    expect(screen.getByText(ar.section.title)).toBeTruthy()
    expect(screen.getByText(ar.section.hint)).toBeTruthy()
    expect(screen.queryByText(/عرض الكل/)).toBeNull()
  })

  it('with places: shows at most 3 newest and a see-all row to /saved', () => {
    useSavedStore.setState({ saved: { a: true, b: true, c: true, d: true, e: true } })
    renderUi(<SavedSection />)
    expect(screen.getByText('place-e')).toBeTruthy()
    expect(screen.getByText('place-c')).toBeTruthy()
    expect(screen.queryByText('place-b')).toBeNull()
    expect(screen.queryByText(ar.section.hint)).toBeNull()
    fireEvent.press(screen.getByText(ar.section.seeAll({ n: '5' })))
    expect(mockPush).toHaveBeenCalledWith('/saved')
  })
})
