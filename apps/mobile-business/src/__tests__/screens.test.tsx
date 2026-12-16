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
    expect(Number.isInteger(JS_BUILD) && JS_BUILD > 0).toBe(true)
    expect(screen.getByText(versionLabel('0.1.0', JS_BUILD))).toBeTruthy()
    expect(versionLabel('0.1.0', 4)).toBe(
      `الإصدار ${ltr('0.1.0')} · بناء ${ltr('4')}`,
    )
  })

  it('has a sign-out button and no dev session link', () => {
    wrap(<Account />)
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeTruthy()
    expect(screen.queryByText('رجوع لتسجيل الدخول (تطوير)')).toBeNull()
  })
})

describe('auth stack', () => {
  it('opens on sign-in, with invite pushed above it', () => {
    const layout = require('@/app/(auth)/_layout')
    expect(layout.unstable_settings.initialRouteName).toBe('sign-in')
  })

  it('sign-in shows the version and JS build', () => {
    const SignIn = require('@/app/(auth)/sign-in').default
    wrap(<SignIn />)
    expect(screen.getByText(versionLabel('0.1.0', JS_BUILD))).toBeTruthy()
  })

  it('sign-in pushes the invite screen', () => {
    const { useRouter } = require('expo-router')
    const SignIn = require('@/app/(auth)/sign-in').default
    wrap(<SignIn />)
    fireEvent.press(screen.getByRole('button', { name: 'عندي كود دعوة' }))
    expect(useRouter().push).toHaveBeenCalledWith('/invite')
  })
})

describe('invite screen', () => {
  const press = () => {
    const { useRouter } = require('expo-router')
    const Invite = require('@/app/(auth)/invite').default
    const router = useRouter()
    router.back.mockClear()
    router.replace.mockClear()
    wrap(<Invite />)
    fireEvent.press(screen.getByRole('button', { name: 'رجوع لتسجيل الدخول' }))
    return router
  }

  it('goes back when there is history', () => {
    const { useRouter } = require('expo-router')
    useRouter().canGoBack.mockReturnValue(true)
    const router = press()
    expect(router.back).toHaveBeenCalled()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('replaces with sign-in when there is nothing to go back to', () => {
    const { useRouter } = require('expo-router')
    useRouter().canGoBack.mockReturnValue(false)
    const router = press()
    expect(router.replace).toHaveBeenCalledWith('/sign-in')
    expect(router.back).not.toHaveBeenCalled()
  })
})
