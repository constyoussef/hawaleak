import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useThemeStore } from '@/store/useThemeStore'
import { AppearancePicker } from '../AppearancePicker'

describe('AppearancePicker', () => {
  it('shows the three options and updates the preference', () => {
    renderUi(<AppearancePicker />)
    expect(screen.getByText('المظهر')).toBeTruthy()
    expect(screen.getByText('النظام')).toBeTruthy()
    fireEvent.press(screen.getByText('غامق'))
    expect(useThemeStore.getState().preference).toBe('dark')
  })
})
