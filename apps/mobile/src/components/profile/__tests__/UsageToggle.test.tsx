import { Linking } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useUsageStore } from '@/store/useUsageStore'
import { PRIVACY_USAGE_URL, UsageToggle } from '../UsageToggle'

jest.mock('expo-secure-store', () => ({}))

beforeEach(() => useUsageStore.setState({ enabled: true, installId: 'abc' }))

describe('UsageToggle', () => {
  it('is a switch showing the state, with the helper text', () => {
    renderUi(<UsageToggle />)
    const sw = screen.getByRole('switch')
    expect(sw.props.accessibilityState).toMatchObject({ checked: true })
    expect(screen.getByText('مشاركة بيانات الاستخدام')).toBeTruthy()
    expect(screen.getByText('بتساعدنا نعرف الناس في منطقتك محتاجة إيه. من غير اسمك ولا رقمك.')).toBeTruthy()
    expect(screen.getByText('إيه اللي بنجمعه؟')).toBeTruthy()
  })

  it('never claims the data is anonymous (an install ID is used)', () => {
    renderUi(<UsageToggle />)
    expect(screen.queryByText(/مجهول/)).toBeNull()
  })

  it('toggling off disables usage and deletes the install id; on re-enables', () => {
    renderUi(<UsageToggle />)
    fireEvent(screen.getByRole('switch'), 'valueChange', false)
    expect(useUsageStore.getState()).toMatchObject({ enabled: false, installId: null })
    expect(screen.getByRole('switch').props.accessibilityState).toMatchObject({ checked: false })
    fireEvent(screen.getByRole('switch'), 'valueChange', true)
    expect(useUsageStore.getState().enabled).toBe(true)
  })

  it('opens the privacy page from the link', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    renderUi(<UsageToggle />)
    fireEvent.press(screen.getByText('اعرف أكتر'))
    expect(open).toHaveBeenCalledWith('https://hawaleak.com/ar/privacy#usage')
    expect(PRIVACY_USAGE_URL).toBe('https://hawaleak.com/ar/privacy#usage')
  })
})
