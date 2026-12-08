import { screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import HomeScreen from '../(tabs)/index'

const mockArea = jest.fn()
const mockBrowse = jest.fn()

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea() }))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: () => mockBrowse(),
}))
jest.mock('@/components/doctors/DoctorsTodayCard', () => ({
  DoctorsTodayCard: () => null,
}))
jest.mock('@/components/places/NightPharmacyCard', () => ({
  NightPharmacyCard: () => null,
}))

const pending = { isPending: true, isError: false, data: undefined, refetch: jest.fn() }

describe('HomeScreen', () => {
  it('shows skeletons, not a spinner, on first load', () => {
    mockArea.mockReturnValue(pending)
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByTestId('home-tiles-skeleton')).toBeTruthy()
    expect(screen.getByText('محتاج إيه؟')).toBeTruthy()
  })

  it('shows open-now skeleton rows once the area is known', () => {
    mockArea.mockReturnValue({
      ...pending,
      isPending: false,
      data: {
        nameAr: 'فاقوس',
        types: [{ type: 'PHARMACY', count: 3 }],
      },
    })
    mockBrowse.mockReturnValue(pending)
    renderUi(<HomeScreen />)
    expect(screen.getByTestId('home-open-skeleton')).toBeTruthy()
    expect(screen.getByText('فاقوس')).toBeTruthy()
    expect(screen.queryByTestId('home-tiles-skeleton')).toBeNull()
  })
})
