import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useThemeStore } from '@/store/useThemeStore'
import { AppearancePicker } from '../AppearancePicker'

describe('AppearancePicker', () => {
  it('shows the current mode as the row value', () => {
    useThemeStore.setState({ preference: 'light' })
    renderUi(<AppearancePicker />)
    expect(screen.getByText('المظهر')).toBeTruthy()
    expect(screen.getByText('فاتح')).toBeTruthy()
    expect(screen.queryByText('غامق')).toBeNull()
  })

  it('opens the chooser and applies the choice at once', () => {
    useThemeStore.setState({ preference: 'system' })
    renderUi(<AppearancePicker />)
    fireEvent.press(screen.getByText('المظهر'))
    expect(screen.getByLabelText('غامق')).toBeTruthy()
    expect(screen.getByLabelText('فاتح')).toBeTruthy()
    fireEvent.press(screen.getByLabelText('غامق'))
    expect(useThemeStore.getState().preference).toBe('dark')
  })
})
