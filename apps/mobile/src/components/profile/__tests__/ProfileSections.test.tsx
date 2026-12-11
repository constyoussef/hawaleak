import { Alert, Linking } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { JS_BUILD } from '@/lib/appVersion'
import { ltr } from '@/lib/buildInfo'
import { logout } from '@/lib/api'
import { ProfileHeader, TAGLINE } from '../ProfileHeader'
import { LogoutRow } from '../LogoutRow'
import { AboutSection } from '../AboutSection'
import { VersionFooter } from '../VersionFooter'

jest.mock('expo-secure-store', () => ({}))
jest.mock('expo-updates', () => ({
  updateId: null,
  isEmbeddedLaunch: true,
  channel: 'production',
  runtimeVersion: '1.0.0',
  createdAt: null,
}))
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}))
jest.mock('@/lib/api', () => ({
  logout: jest.fn().mockResolvedValue(undefined),
}))
jest.mock('@/lib/support', () => ({
  SUPPORT_WHATSAPP: '201555822172',
  PRIVACY_URL: 'https://hawaleak.com/ar/privacy',
  ABOUT_URL: 'https://hawaleak.com/ar/about',
}))

const setUser = (
  role: UserRole | null,
  extra: { email?: string; phone?: string } = {},
) =>
  useAuthStore.setState({
    user: role
      ? {
          id: 'u1',
          role,
          email: extra.email ?? null,
          phone: extra.phone ?? null,
        }
      : null,
  })

const withQuery = (ui: React.ReactElement) =>
  renderUi(
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>,
  )

beforeEach(() => {
  setUser(null)
  jest.clearAllMocks()
})

describe('ProfileHeader', () => {
  it('signed out: app identity and tagline', () => {
    renderUi(<ProfileHeader />)
    expect(screen.getByText('حواليك')).toBeTruthy()
    expect(screen.getByText(TAGLINE)).toBeTruthy()
  })

  it('owner: phone and chip', () => {
    setUser(UserRole.PLACE_OWNER, { phone: '01012345678' })
    renderUi(<ProfileHeader />)
    expect(screen.getByText(ltr('01012345678'))).toBeTruthy()
    expect(screen.getByText('صاحب مكان')).toBeTruthy()
  })

  it('claimant: phone and ownership-request chip', () => {
    setUser(UserRole.USER, { phone: '01012345678' })
    renderUi(<ProfileHeader />)
    expect(screen.getByText('طلب ملكية')).toBeTruthy()
  })

  it('staff: email and chip', () => {
    setUser(UserRole.DATA_ENTRY, { email: 'a@b.com' })
    renderUi(<ProfileHeader />)
    expect(screen.getByText(ltr('a@b.com'))).toBeTruthy()
    expect(screen.getByText('فريق العمل')).toBeTruthy()
    expect(screen.getByText('A')).toBeTruthy()
  })
})

describe('LogoutRow', () => {
  it('is hidden when signed out', () => {
    withQuery(<LogoutRow />)
    expect(screen.queryByText('تسجيل الخروج')).toBeNull()
  })

  it('asks first, then logs out', async () => {
    setUser(UserRole.PLACE_OWNER, { phone: '01012345678' })
    withQuery(<LogoutRow />)
    fireEvent.press(screen.getByLabelText('تسجيل الخروج'))
    expect(logout).not.toHaveBeenCalled()
    await act(async () => {
      fireEvent.press(screen.getByText('اخرج'))
    })
    expect(logout).toHaveBeenCalledTimes(1)
  })
})

describe('AboutSection', () => {
  it('opens the WhatsApp link', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    renderUi(<AboutSection />)
    fireEvent.press(screen.getByText('تواصل معنا على واتساب'))
    expect(open).toHaveBeenCalledWith('https://wa.me/201555822172')
    fireEvent.press(screen.getByText('سياسة الخصوصية'))
    expect(open).toHaveBeenCalledWith('https://hawaleak.com/ar/privacy')
  })
})

describe('VersionFooter', () => {
  it('shows the version and build, and details on long press', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    renderUi(<VersionFooter />)
    const text = screen.getByText(/الإصدار/)
    expect(text.props.children.replace(/[⁦⁩]/g, '')).toBe(
      `الإصدار 1.0.0 · بناء ${JS_BUILD}`,
    )
    fireEvent(text, 'longPress')
    expect(alert).toHaveBeenCalledWith(
      'تفاصيل البناء',
      expect.stringContaining('مدمج'),
      expect.any(Array),
    )
  })
})
