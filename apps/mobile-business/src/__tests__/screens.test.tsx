import { fireEvent, render, screen } from '@testing-library/react-native'
import { ThemeProvider } from '@/theme'
import { useDevSession } from '@/store/useDevSession'
import { JS_BUILD, ltr, versionLabel } from '@/lib/appVersion'
import SignIn from '@/app/(auth)/sign-in'
import Home from '@/app/(app)/index'
import Branches from '@/app/(app)/branches'
import Catalog from '@/app/(app)/catalog'
import Team from '@/app/(app)/team'
import Account from '@/app/(app)/account'
import { BusinessSwitcher } from '@/components/layout/BusinessSwitcher'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}))

const wrap =(ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)

describe('sign-in', () => {
  it('shows the title, disabled fields and the note', () => {
    wrap(<SignIn />)
    expect(screen.getByText('حواليك بيزنس')).toBeTruthy()
    expect(screen.getByText('تسجيل الدخول قريباً')).toBeTruthy()
    expect(screen.getByLabelText('رقم الموبايل').props.editable).toBe(false)
    expect(screen.getByLabelText('كلمة السر').props.editable).toBe(false)
    expect(screen.getByRole('button', { name: 'تسجيل الدخول' }).props.accessibilityState.disabled).toBe(true)
  })

  it('dev link flips the dev session on', () => {
    useDevSession.setState({ signedIn: false })
    wrap(<SignIn />)
    fireEvent.press(screen.getByText('معاينة التطبيق (تطوير)'))
    expect(useDevSession.getState().signedIn).toBe(true)
  })
})

describe('tabs', () => {
  const cases: [string, React.ComponentType, string][] = [
    ['الرئيسية', Home, 'نظرة سريعة على نشاطك'],
    ['الفروع', Branches, 'فروع نشاطك ومواعيدها'],
    ['الكتالوج', Catalog, 'كتالوج نشاطك'],
    ['الفريق', Team, 'فريق نشاطك'],
  ]
  it.each(cases)('%s renders its title and "قريباً"', (_name, Screen, title) => {
    wrap(<Screen />)
    expect(screen.getByText(title)).toBeTruthy()
    expect(screen.getByText('قريباً')).toBeTruthy()
  })
})

describe('account', () => {
  it('shows the version footer with isolated numbers', () => {
    wrap(<Account />)
    expect(JS_BUILD).toBe(1)
    expect(screen.getByText(versionLabel('0.1.0', 1))).toBeTruthy()
    expect(versionLabel('0.1.0', 1)).toBe(`الإصدار ${ltr('0.1.0')} · بناء ${ltr('1')}`)
  })

  it('dev link signs out of the preview', () => {
    useDevSession.setState({ signedIn: true })
    wrap(<Account />)
    fireEvent.press(screen.getByText('رجوع لتسجيل الدخول (تطوير)'))
    expect(useDevSession.getState().signedIn).toBe(false)
  })
})

describe('business switcher', () => {
  it('is a disabled placeholder', () => {
    wrap(<BusinessSwitcher />)
    expect(screen.getByText('اختار نشاطك · قريباً')).toBeTruthy()
  })
})
