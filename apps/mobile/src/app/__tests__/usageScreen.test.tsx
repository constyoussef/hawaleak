import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useUsageStore } from '@/store/useUsageStore'
import UsageScreen from '../privacy/usage'

jest.mock('expo-secure-store', () => ({}))
const mockBack = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn() }) }))

beforeEach(() => useUsageStore.setState({ enabled: true, installId: 'abc' }))

describe('usage screen', () => {
  it('has the switch, the explanation and a back button', () => {
    renderUi(<UsageScreen />)
    expect(screen.getByRole('switch').props.accessibilityState).toMatchObject({ checked: true })
    expect(screen.getByText('إيه اللي بنجمعه؟')).toBeTruthy()
    fireEvent.press(screen.getByLabelText('رجوع'))
    expect(mockBack).toHaveBeenCalled()
  })

  it('switching off keeps the existing behaviour: disabled and install id deleted', () => {
    renderUi(<UsageScreen />)
    fireEvent(screen.getByRole('switch'), 'valueChange', false)
    expect(useUsageStore.getState()).toMatchObject({ enabled: false, installId: null })
  })
})
