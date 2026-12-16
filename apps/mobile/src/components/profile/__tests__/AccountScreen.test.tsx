import { Linking } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, screen } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ar, en } from '@/i18n/account'
import { useAuthStore } from '@/store/useAuthStore'
import { useThemeStore } from '@/store/useThemeStore'
import { useUsageStore } from '@/store/useUsageStore'
import { ActivitySection } from '../ActivitySection'
import { AppearancePicker } from '../AppearancePicker'
import { OwnerEntry } from '../OwnerEntry'
import { PrivacySection } from '../PrivacySection'
import { StaffEntry } from '../StaffEntry'

jest.mock('expo-secure-store', () => ({}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@/lib/api', () => ({ api: { get: jest.fn().mockResolvedValue({ data: [] }) } }))
jest.mock('@/hooks/useClaims', () => ({
  useOnlineClaims: () => true,
  useMyClaims: () => ({
    data: [{ status: 'PENDING' }, { status: 'UNDER_REVIEW' }, { status: 'APPROVED' }],
  }),
}))
jest.mock('@/hooks/useStaffPlaces', () => ({ useMyPlaces: () => ({ data: [{ id: 'a' }, { id: 'b' }] }) }))
jest.mock('@/hooks/useArea', () => ({
  useAreas: () => ({ data: [{ slug: 'faqous', nameAr: 'فاقوس' }] }),
}))

const setUser = (role: UserRole | null) =>
  useAuthStore.setState({
    user: role ? { id: 'u1', role, email: 'a@b.com', phone: '01012345678' } : null,
  })

const withQuery = (ui: React.ReactElement) =>
  renderUi(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

beforeEach(() => {
  jest.clearAllMocks()
  setUser(null)
})

describe('role-based visibility', () => {
  it('guest: no activity or workspace; owner bridge and discreet staff sign-in show', () => {
    withQuery(
      <>
        <ActivitySection />
        <OwnerEntry />
        <StaffEntry />
      </>,
    )
    expect(screen.queryByText('مساحة العمل')).toBeNull()
    expect(screen.queryByText('نشاطي')).toBeNull()
    fireEvent.press(screen.getByText('أنا صاحب مكان'))
    expect(mockPush).toHaveBeenCalledWith('/owner/start')
    fireEvent.press(screen.getByText('دخول فريق العمل'))
    expect(mockPush).toHaveBeenCalledWith('/login')
  })

  it('staff: workspace with quick add and a real count; no owner bridge, no staff sign-in', () => {
    setUser(UserRole.DATA_ENTRY)
    withQuery(
      <>
        <ActivitySection />
        <OwnerEntry />
        <StaffEntry />
      </>,
    )
    expect(screen.getByText('مساحة العمل')).toBeTruthy()
    expect(screen.getByText('إضافة سريعة')).toBeTruthy()
    expect(screen.getByText(/في آخر 7 أيام/)).toBeTruthy()
    expect(screen.queryByText('أنا صاحب مكان')).toBeNull()
    expect(screen.queryByText('دخول فريق العمل')).toBeNull()
  })

  it('owner: my place and requests with the open count; no staff workspace', () => {
    setUser(UserRole.PLACE_OWNER)
    withQuery(
      <>
        <ActivitySection />
        <OwnerEntry />
      </>,
    )
    expect(screen.getByText('نشاطي')).toBeTruthy()
    expect(screen.getByText('مكاني')).toBeTruthy()
    expect(screen.getByText(/2.*مفتوح/)).toBeTruthy()
    expect(screen.queryByText('مساحة العمل')).toBeNull()
    expect(screen.queryByText('أنا صاحب مكان')).toBeNull()
  })

  it('claimant (plain USER): requests but not "my place"', () => {
    setUser(UserRole.USER)
    withQuery(<ActivitySection />)
    expect(screen.getByText('طلباتي')).toBeTruthy()
    expect(screen.queryByText('مكاني')).toBeNull()
  })
})

describe('AppearancePicker', () => {
  it('switches the stored preference at once', () => {
    useThemeStore.setState({ preference: 'system' })
    renderUi(<AppearancePicker />)
    fireEvent.press(screen.getByLabelText('غامق'))
    expect(useThemeStore.getState().preference).toBe('dark')
    fireEvent.press(screen.getByLabelText('فاتح'))
    expect(useThemeStore.getState().preference).toBe('light')
    expect(screen.getByLabelText('فاتح').props.accessibilityState).toMatchObject({ selected: true })
  })
})

describe('PrivacySection', () => {
  it('location row opens the OS settings, not a fake grant', () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined)
    withQuery(<PrivacySection />)
    fireEvent.press(screen.getByText('إذن الموقع'))
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('area row shows the chosen area and goes to the picker', async () => {
    const { useAreaStore } = jest.requireActual('@/store/useAreaStore')
    useAreaStore.setState({ slug: 'faqous' })
    withQuery(<PrivacySection />)
    expect(screen.getByText('فاقوس')).toBeTruthy()
    fireEvent.press(screen.getByText('منطقتي'))
    expect(mockPush).toHaveBeenCalledWith('/areas')
  })

  it('hides change password and delete account for guests and staff', () => {
    withQuery(<PrivacySection />)
    expect(screen.queryByText(ar.privacy.changePassword)).toBeNull()
    expect(screen.queryByText(ar.privacy.deleteAccount)).toBeNull()

    setUser(UserRole.DATA_ENTRY)
    withQuery(<PrivacySection />)
    expect(screen.queryByText(ar.privacy.changePassword)).toBeNull()
    expect(screen.queryByText(ar.privacy.deleteAccount)).toBeNull()

    setUser(UserRole.ADMIN)
    withQuery(<PrivacySection />)
    expect(screen.queryByText(ar.privacy.changePassword)).toBeNull()
    expect(screen.queryByText(ar.privacy.deleteAccount)).toBeNull()
  })

  it('shows change password and delete account for consumer and owner accounts', () => {
    setUser(UserRole.USER)
    withQuery(<PrivacySection />)
    fireEvent.press(screen.getByText(ar.privacy.changePassword))
    expect(mockPush).toHaveBeenCalledWith('/privacy/password')
    fireEvent.press(screen.getByText(ar.privacy.deleteAccount))
    expect(mockPush).toHaveBeenCalledWith('/privacy/delete-account')

    mockPush.mockClear()
    setUser(UserRole.PLACE_OWNER)
    withQuery(<PrivacySection />)
    expect(screen.getByText(ar.privacy.changePassword)).toBeTruthy()
    expect(screen.getByText(ar.privacy.deleteAccount)).toBeTruthy()
  })
})

describe('account strings', () => {
  const keysOf = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    )
  it('English has every Arabic key and no extras', () => {
    expect(keysOf(en).sort()).toEqual(keysOf(ar).sort())
  })
})

describe('usage row on the account page', () => {
  it('shows the current state and opens the usage screen; no switch on the page', () => {
    useUsageStore.setState({ enabled: true })
    withQuery(<PrivacySection />)
    expect(screen.getByText('مفعّلة')).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
    fireEvent.press(screen.getByText('مشاركة بيانات الاستخدام'))
    expect(mockPush).toHaveBeenCalledWith('/privacy/usage')
  })

  it('shows "off" when usage sharing is off', () => {
    useUsageStore.setState({ enabled: false })
    withQuery(<PrivacySection />)
    expect(screen.getByText('متوقفة')).toBeTruthy()
  })
})
