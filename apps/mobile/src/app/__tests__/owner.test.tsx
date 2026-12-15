import type { ReactElement } from 'react'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { PlaceType, StatusOverride, type OwnerPlace } from '@hawaleak/types'
import { ToastProvider } from '@/components/ui'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import OwnerPlaceScreen from '../owner/[id]/index'
import OwnerContactScreen from '../owner/[id]/contact'
import OwnerDetailsScreen from '../owner/[id]/details'
import { haptics } from '@/lib/haptics'

const mockPush = jest.fn()
const mockBack = jest.fn()
const mockPlace = jest.fn()
const mockSetStatus = jest.fn()
const mockUpdate = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'p1' }),
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/lib/haptics', () => ({
  haptics: { selection: jest.fn(), light: jest.fn(), success: jest.fn(), warning: jest.fn(), error: jest.fn() },
}))
jest.mock('@/hooks/useOwner', () => ({
  useOwnerPlace: () => mockPlace(),
  useSetStatus: () => ({ mutate: mockSetStatus, isPending: false }),
  useUpdateOwnerPlace: () => ({ mutate: mockUpdate, isPending: false }),
}))

const render = (ui: ReactElement) => renderUi(<ToastProvider>{ui}</ToastProvider>)

const place = (over: Partial<OwnerPlace> = {}): OwnerPlace =>
  ({
    id: 'p1',
    type: PlaceType.PHARMACY,
    name: 'Pharmacy',
    nameAr: 'صيدلية النور',
    phone: '01012345678',
    whatsapp: null,
    offerings: null,
    hasDelivery: false,
    openStatus: { openNow: true },
    statusOverride: null,
    statusOverrideUntil: null,
    updatedAt: new Date().toISOString(),
    hours: [],
    hoursExceptions: [],
    ...over,
  }) as unknown as OwnerPlace

const loaded = (p: OwnerPlace) => ({ data: p, isPending: false, isError: false, refetch: jest.fn() })

beforeEach(() => jest.clearAllMocks())

describe('owner place hub', () => {
  it('shows a skeleton, not a spinner, while loading', () => {
    mockPlace.mockReturnValue({ isPending: true, isError: false, refetch: jest.fn() })
    render(<OwnerPlaceScreen />)
    expect(screen.getByTestId('screen-skeleton')).toBeTruthy()
  })

  it('leads with the open/closed toggle; tapping a preset saves immediately', () => {
    mockPlace.mockReturnValue(loaded(place()))
    render(<OwnerPlaceScreen />)
    const toggle = screen.getByRole('switch')
    expect(toggle.props.accessibilityState.checked).toBe(true)
    fireEvent.press(toggle)
    expect(screen.getByText('مقفول لحد إمتى؟')).toBeTruthy()
    fireEvent.press(screen.getByText('ساعة'))
    expect(screen.queryByText('تمام')).toBeNull()
    expect(mockSetStatus).toHaveBeenCalledWith(
      expect.objectContaining({ status: StatusOverride.CLOSED, until: expect.any(String) }),
      expect.any(Object),
    )
  })

  it('confirms a save with a toast, not an alert', () => {
    mockPlace.mockReturnValue(loaded(place()))
    mockSetStatus.mockImplementation((_input, { onSuccess }) => onSuccess())
    render(<OwnerPlaceScreen />)
    fireEvent.press(screen.getByRole('switch'))
    act(() => {
      fireEvent.press(screen.getByText('ساعة'))
    })
    expect(screen.getByText('اتحفظ')).toBeTruthy()
    expect(haptics.success).toHaveBeenCalled()
    expect(haptics.error).not.toHaveBeenCalled()
  })

  it('a failed save stays on screen as an inline error', () => {
    mockPlace.mockReturnValue(loaded(place()))
    mockSetStatus.mockImplementation((_input, { onError }) => onError())
    render(<OwnerPlaceScreen />)
    fireEvent.press(screen.getByRole('switch'))
    fireEvent.press(screen.getByText('ساعة'))
    expect(screen.getByText('الحفظ فشل. البيانات محفوظة على الموبايل، جرّب تاني لما النت يرجع.')).toBeTruthy()
    expect(haptics.error).toHaveBeenCalled()
    expect(haptics.success).not.toHaveBeenCalled()
  })

  it('lists what the owner can change; doctors only for a clinic', () => {
    mockPlace.mockReturnValue(loaded(place()))
    render(<OwnerPlaceScreen />)
    expect(screen.getByText('المواعيد')).toBeTruthy()
    expect(screen.queryByText('الدكاترة')).toBeNull()
    fireEvent.press(screen.getByText('المواعيد'))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/owner/[id]/hours', params: { id: 'p1' } })
  })
})

describe('owner contact', () => {
  it('validates the number inline and blocks saving', () => {
    mockPlace.mockReturnValue(loaded(place()))
    render(<OwnerContactScreen />)
    fireEvent.changeText(screen.getByDisplayValue('01012345678'), '123')
    expect(screen.getByText('الرقم مش صحيح — اكتبه زي 01012345678')).toBeTruthy()
    fireEvent.press(screen.getByText('حفظ'))
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('saves, shows a toast and goes back', () => {
    mockPlace.mockReturnValue(loaded(place()))
    mockUpdate.mockImplementation((_input, { onSuccess }) => onSuccess())
    render(<OwnerContactScreen />)
    act(() => {
      fireEvent.press(screen.getByText('حفظ'))
    })
    expect(mockUpdate).toHaveBeenCalled()
    expect(screen.getByText('اتحفظ')).toBeTruthy()
    expect(mockBack).toHaveBeenCalled()
  })
})

describe('owner details: how to find the door', () => {
  const withAddress = place({
    street: 'Nasr St',
    streetAr: 'شارع النصر',
    buildingNumber: '12 أ',
    landmarkAr: 'جنب البنك',
  } as Partial<OwnerPlace>)

  it('edits landmark and access notes, and shows street, number and pin read-only', () => {
    mockPlace.mockReturnValue(loaded(withAddress))
    render(<OwnerDetailsScreen />)
    expect(screen.getByDisplayValue('جنب البنك')).toBeTruthy()
    expect(screen.getByText('شارع النصر')).toBeTruthy()
    expect(screen.getByText('12 أ')).toBeTruthy()
    // No input holds the address: only the two Arabic access fields are there (English stays folded).
    expect(screen.queryByDisplayValue('شارع النصر')).toBeNull()
    expect(screen.getByText('لتعديل العنوان أو الموقع كلّمنا')).toBeTruthy()
  })

  it('saves the access fields with the details, never street, number or pin', () => {
    mockPlace.mockReturnValue(loaded(withAddress))
    render(<OwnerDetailsScreen />)
    fireEvent.changeText(screen.getByDisplayValue('جنب البنك'), 'قدام الجامع')
    fireEvent.press(screen.getByText('حفظ'))
    const body = mockUpdate.mock.calls[0][0]
    expect(body).toMatchObject({ landmarkAr: 'قدام الجامع', accessNotesAr: null, landmark: null, accessNotes: null })
    for (const k of ['street', 'streetAr', 'buildingNumber', 'lat', 'lng']) expect(body).not.toHaveProperty(k)
  })

  it('English fields are behind the "English" toggle', () => {
    mockPlace.mockReturnValue(loaded(withAddress))
    render(<OwnerDetailsScreen />)
    expect(screen.queryByText('Landmark')).toBeNull()
    fireEvent.press(screen.getByText('English'))
    expect(screen.getByText('Landmark')).toBeTruthy()
  })
})
