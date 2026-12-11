import { fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactElement } from 'react'
import { ThemeProvider } from '@/theme'
import { useDevSession } from '@/store/useDevSession'
import { versionLabel } from '@/lib/appVersion'
import SignIn from '../(auth)/sign-in'
import Home from '../(app)/index'
import History from '../(app)/history'
import Account from '../(app)/account'

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}))

const renderThemed = (ui: ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)

beforeEach(() => useDevSession.setState({ signedIn: false }))

describe('sign-in', () => {
  it('shows the title, a note and only disabled controls', () => {
    renderThemed(<SignIn />)
    expect(screen.getByText('حواليك دليفري')).toBeTruthy()
    expect(screen.getByText('تسجيل دخول المندوبين قريباً')).toBeTruthy()
    expect(screen.getByLabelText('رقم الموبايل').props.editable).toBe(false)
    expect(screen.getByLabelText('الكود').props.editable).toBe(false)
    expect(screen.getByRole('button', { name: 'ابعت الكود' }).props.accessibilityState.disabled).toBe(true)
  })

  it('dev preview link flips the session', () => {
    renderThemed(<SignIn />)
    fireEvent.press(screen.getByText('معاينة التطبيق (تطوير)'))
    expect(useDevSession.getState().signedIn).toBe(true)
  })
})

describe('home', () => {
  it('has a disabled availability toggle and an empty current task', () => {
    renderThemed(<Home />)
    const toggle = screen.getByRole('switch', { name: 'متاح لاستلام الطلبات' })
    expect(toggle.props.disabled).toBe(true)
    expect(toggle.props.accessibilityState.disabled).toBe(true)
    expect(toggle.props.accessibilityState.checked).toBe(false)
    expect(screen.getByText('مهمتك الحالية')).toBeTruthy()
    expect(screen.getByText('هنا هتظهر المهمة اللي معاك')).toBeTruthy()
    expect(screen.getAllByText('قريباً').length).toBeGreaterThanOrEqual(2)
  })
})

describe('history', () => {
  it('renders the empty state', () => {
    renderThemed(<History />)
    expect(screen.getByText('طلباتك اللي وصلتها')).toBeTruthy()
    expect(screen.getByText('قريباً')).toBeTruthy()
  })
})

describe('account', () => {
  it('renders the version footer from the config version and JS_BUILD', () => {
    renderThemed(<Account />)
    expect(screen.getByTestId('version-footer').props.children).toBe(versionLabel('0.1.0', 1))
    expect(versionLabel('0.1.0', 1).replace(/[⁦⁩]/g, '')).toBe('الإصدار 0.1.0 · بناء 1')
  })

  it('dev link returns to sign-in', () => {
    useDevSession.setState({ signedIn: true })
    renderThemed(<Account />)
    fireEvent.press(screen.getByText('رجوع لتسجيل الدخول (تطوير)'))
    expect(useDevSession.getState().signedIn).toBe(false)
  })
})
