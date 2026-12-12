import { fireEvent, render, screen } from '@testing-library/react-native'
import { ThemeProvider } from '@/theme'
import { JS_BUILD, ltr, versionLabel } from '@/lib/appVersion'
import Catalog from '@/app/(app)/catalog'
import Account from '@/app/(app)/account'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}))

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}))

const wrap = (ui: React.ReactElement) =>
  render(<ThemeProvider>{ui}</ThemeProvider>)

describe('tabs', () => {
  const cases: [string, React.ComponentType, string][] = [
    ['الكتالوج', Catalog, 'كتالوج نشاطك'],
  ]
  it.each(cases)(
    '%s renders its title and "قريباً"',
    (_name, Screen, title) => {
      wrap(<Screen />)
      expect(screen.getByText(title)).toBeTruthy()
      expect(screen.getByText('قريباً')).toBeTruthy()
    },
  )
})

describe('account', () => {
  it('shows the version footer with isolated numbers', () => {
    wrap(<Account />)
    expect(JS_BUILD).toBe(3)
    expect(screen.getByText(versionLabel('0.1.0', 3))).toBeTruthy()
    expect(versionLabel('0.1.0', 3)).toBe(
      `الإصدار ${ltr('0.1.0')} · بناء ${ltr('3')}`,
    )
  })

  it('has a sign-out button and no dev session link', () => {
    wrap(<Account />)
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeTruthy()
    expect(screen.queryByText('رجوع لتسجيل الدخول (تطوير)')).toBeNull()
  })
})

describe('invite screen', () => {
  it('"رجوع لتسجيل الدخول" navigates explicitly to sign-in', () => {
    const { useRouter } = require('expo-router')
    const Invite = require('@/app/(auth)/invite').default
    wrap(<Invite />)
    fireEvent.press(screen.getByRole('button', { name: 'رجوع لتسجيل الدخول' }))
    expect(useRouter().replace).toHaveBeenCalledWith('/sign-in')
  })
})
