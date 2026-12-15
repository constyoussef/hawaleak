import type { ReactElement } from 'react'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { PlaceType } from '@hawaleak/types'
import { ToastProvider } from '@/components/ui'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import AddPlaceScreen from '../staff/add'
import StaffDoctorScreen from '../staff/doctor'

const mockPush = jest.fn()
const mockBack = jest.fn()
const mockSaveEntry = jest.fn()
const mockRemove = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => ({ placeId: 'c1', doctorId: 'd1' }),
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useStaffPlaces', () => ({
  useSavePlaceEntry: () => ({ mutateAsync: mockSaveEntry }),
}))
jest.mock('@/store/useQuickAddDraft', () => ({
  useQuickAddDraft: (sel: (s: object) => unknown) =>
    sel({ draft: {}, update: jest.fn(), reset: jest.fn() }),
}))
// The form itself is covered in QuickAddForm.test; here only its submit matters.
jest.mock('@/components/staff/QuickAddForm', () => ({
  QuickAddForm: ({ onSubmit }: { onSubmit: (i: object) => Promise<void> }) => {
    const { Pressable, Text } = require('react-native')
    return (
      <Pressable onPress={() => onSubmit({})}>
        <Text>submit</Text>
      </Pressable>
    )
  },
}))
jest.mock('@/hooks/useDoctors', () => ({
  useDoctor: () => ({
    isPending: false,
    isError: false,
    data: {
      id: 'd1',
      name: 'Dr',
      nameAr: 'أحمد',
      title: 'DR',
      specialty: 'PEDIATRICS',
      practices: [{ place: { id: 'c1' }, hours: [], fee: null }],
    },
  }),
  useSaveDoctor: () => ({ mutateAsync: jest.fn() }),
  useRemovePractice: () => ({ mutateAsync: mockRemove }),
}))
jest.mock('@/components/staff/BuildingStep', () => ({
  BuildingStep: ({ placeId }: { placeId: string }) => {
    const { Text } = require('react-native')
    return <Text>{`building-step:${placeId}`}</Text>
  },
}))
jest.mock('@/hooks/usePlaces', () => ({ usePlace: () => ({ data: undefined }) }))

const render = (ui: ReactElement) => renderUi(<ToastProvider>{ui}</ToastProvider>)

beforeEach(() => jest.clearAllMocks())

describe('staff add', () => {
  it('a saved place is confirmed with a toast', async () => {
    mockSaveEntry.mockResolvedValue({
      id: 'p1',
      type: PlaceType.PHARMACY,
      category: { slug: 'pharmacy', supportsDoctors: false },
      nameAr: 'صيدلية النور',
    })
    render(<AddPlaceScreen />)
    await act(async () => fireEvent.press(screen.getByText('submit')))
    expect(screen.getByText('اتحفظ: صيدلية النور')).toBeTruthy()
  })

  it('after a save the success screen offers the building step, then the next place', async () => {
    mockSaveEntry.mockResolvedValue({
      id: 'p1',
      lat: 30.5,
      lng: 31.8,
      category: { slug: 'pharmacy', supportsDoctors: false },
      nameAr: 'صيدلية النور',
    })
    render(<AddPlaceScreen />)
    await act(async () => fireEvent.press(screen.getByText('submit')))
    expect(screen.getByText('building-step:p1')).toBeTruthy()
    expect(screen.queryByText('ضيف دكاترة')).toBeNull()
    fireEvent.press(screen.getByText('مكان تاني'))
    expect(screen.getByText('submit')).toBeTruthy()
  })

  it('a saved clinic offers to add its doctors', async () => {
    mockSaveEntry.mockResolvedValue({
      id: 'c9',
      type: PlaceType.CLINIC,
      category: { slug: 'clinic', supportsDoctors: true },
      nameAr: 'عيادة',
    })
    render(<AddPlaceScreen />)
    await act(async () => fireEvent.press(screen.getByText('submit')))
    fireEvent.press(screen.getByText('ضيف دكاترة'))
    expect(mockPush).toHaveBeenCalledWith('/staff/edit/c9')
  })
})

describe('staff doctor', () => {
  it('removing from the clinic asks first, then goes back', async () => {
    mockRemove.mockResolvedValue(undefined)
    render(<StaffDoctorScreen />)
    fireEvent.press(screen.getByText('شيل من العيادة'))
    expect(mockRemove).not.toHaveBeenCalled()
    expect(screen.getByText('الدكتور هيتشال من العيادة دي بس. متأكد؟')).toBeTruthy()
    await act(async () => fireEvent.press(screen.getByText('شيل')))
    expect(mockRemove).toHaveBeenCalledWith({ doctorId: 'd1', placeId: 'c1' })
    expect(mockBack).toHaveBeenCalled()
  })
})
