import { fireEvent, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import type { PublicDoctor } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace } from '@/lib/contact'
import { DoctorCard } from '../DoctorCard'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn() }))

const doctor = (openNow: boolean): PublicDoctor =>
  ({
    id: 'd1',
    name: 'Ahmed Salem',
    nameAr: 'أحمد سالم',
    title: 'DOCTOR',
    specialty: 'PEDIATRICS',
    practices: [
      {
        id: 'pr1',
        place: { id: 'p1', name: 'Clinic', nameAr: 'عيادة النور', phone: '01012345678' },
        status: openNow ? { openNow: true } : { openNow: false },
        today: [],
        hours: [{}],
        fee: 150,
        bookingPhone: null,
      },
    ],
  }) as unknown as PublicDoctor

describe('DoctorCard', () => {
  beforeEach(() => jest.clearAllMocks())

  it('available now: not dimmed, shows the today line and fee', () => {
    renderUi(<DoctorCard doctor={doctor(true)} />)
    expect(screen.getByText('بيكشف دلوقتي')).toBeTruthy()
    expect(screen.getByLabelText('الكشف 150ج')).toBeTruthy()
    expect(screen.getByTestId('doctor-avatar', { includeHiddenElements: true })).toBeTruthy()
    const style = StyleSheet.flatten(
      screen.getByRole('button', { name: 'د. أحمد سالم' }).props.style,
    )
    expect(style.opacity).toBeUndefined()
  })

  it('not seeing patients today: dimmed', () => {
    renderUi(<DoctorCard doctor={doctor(false)} />)
    expect(screen.getByText('مش بيكشف النهارده')).toBeTruthy()
    const style = StyleSheet.flatten(
      screen.getByRole('button', { name: 'د. أحمد سالم' }).props.style,
    )
    expect(style.opacity).toBe(0.6)
  })

  it('opens the profile and calls without opening it', () => {
    renderUi(<DoctorCard doctor={doctor(true)} />)
    fireEvent.press(
      screen.getAllByRole('button', { name: 'اتصال بـ د. أحمد سالم' }).at(-1)!,
    )
    expect(callPlace).toHaveBeenCalledWith('01012345678', 'p1')
    expect(mockPush).not.toHaveBeenCalled()
    fireEvent.press(screen.getByRole('button', { name: 'د. أحمد سالم' }))
    expect(mockPush).toHaveBeenCalledWith('/doctor/d1')
  })
})
