import { Linking } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, screen } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ar, en } from '@/i18n/account'
import { useAuthStore } from '@/store/useAuthStore'
import { useThemeStore } from '@/store/useThemeStore'
import { useUsageStore } from '@/store/useUsageStore'
import { ActivitySection, OwnerWork, StaffWork } from '../ActivitySection'
import { AccountGroup } from '../AccountGroup'
import { AppearancePicker } from '../AppearancePicker'
import { ProfileTiles } from '../ProfileTiles'
import { useSavedStore } from '@/store/useSavedStore'
import { useAreaStore } from '@/store/useAreaStore'
import { OwnerEntry } from '../OwnerEntry'
import { PrivacySection } from '../PrivacySection'
import { StaffEntry } from '../StaffEntry'

jest.mock('expo-secure-store', () => ({}))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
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
    expect(screen.getByText('ضيف مكان')).toBeTruthy()
    expect(screen.getByText('إضافة سريعة من الموقع')).toBeTruthy()
    expect(screen.getByText(/في آخر 7 أيام/)).toBeTruthy()
    expect(screen.queryByText('أنا صاحب مكان')).toBeNull()
    expect(screen.queryByText('دخول فريق العمل')).toBeNull()
  })

  it('owner: my place; requests live in the tile, not a row; no staff workspace', () => {
    setUser(UserRole.PLACE_OWNER)
    withQuery(
      <>
        <ActivitySection />
        <OwnerEntry />
      </>,
    )
    expect(screen.getByText('نشاطي')).toBeTruthy()
    expect(screen.getByText('مكاني')).toBeTruthy()
    expect(screen.queryByText('ضيف نشاطي')).toBeNull()
    expect(screen.queryByText('مساحة العمل')).toBeNull()
    expect(screen.queryByText('أنا صاحب مكان')).toBeNull()
  })

  it('claimant (plain USER): no "my place", no add-business', () => {
    setUser(UserRole.USER)
    withQuery(<ActivitySection />)
    expect(screen.queryByText('مكاني')).toBeNull()
    expect(screen.queryByText('ضيف نشاطي')).toBeNull()
  })

  it('adding is staff-only: quick add shows for staff and for nobody else', () => {
    for (const role of [null, UserRole.USER, UserRole.PLACE_OWNER]) {
      setUser(role)
      const view = withQuery(
        <>
          <StaffWork />
          <OwnerWork />
          <OwnerEntry />
        </>,
      )
      expect(screen.queryByText('ضيف مكان')).toBeNull()
      expect(screen.queryByText('ضيف نشاطي')).toBeNull()
      view.unmount()
    }
    setUser(UserRole.ADMIN)
    withQuery(<StaffWork />)
    fireEvent.press(screen.getByText('ضيف مكان'))
    expect(mockPush).toHaveBeenCalledWith('/staff/add')
  })

  it('guest claim row says only claiming', () => {
    withQuery(<OwnerEntry />)
    expect(screen.getByText('اطلب ملكية مكانك')).toBeTruthy()
  })
})

describe('ProfileTiles', () => {
  beforeEach(() => {
    useSavedStore.setState({ saved: {} })
    useAreaStore.setState({ slug: null })
  })

  it('shows nothing for a guest with no saved places and no area', () => {
    withQuery(<ProfileTiles />)
    expect(screen.queryByText('محفوظات')).toBeNull()
    expect(screen.queryByText('طلباتي')).toBeNull()
    expect(screen.queryByText('منطقتي')).toBeNull()
  })

  it('saved and area tiles appear with real data and open their screens', () => {
    useSavedStore.setState({ saved: { a: true, b: true } })
    useAreaStore.setState({ slug: 'faqous' })
    withQuery(<ProfileTiles />)
    expect(screen.getByText('فاقوس')).toBeTruthy()
    fireEvent.press(screen.getByText('محفوظات'))
    expect(mockPush).toHaveBeenCalledWith('/saved')
    fireEvent.press(screen.getByText('منطقتي'))
    expect(mockPush).toHaveBeenCalledWith('/areas')
    expect(screen.queryByText('طلباتي')).toBeNull()
  })

  it('requests tile shows for claimants (real claims) and opens the requests screen', () => {
    setUser(UserRole.USER)
    withQuery(<ProfileTiles />)
    fireEvent.press(screen.getByText('طلباتي'))
    expect(mockPush).toHaveBeenCalledWith('/owner/requests')
  })
})

describe('AccountGroup', () => {
  it('is hidden for guests', () => {
    withQuery(<AccountGroup />)
    expect(screen.queryByText(ar.signOut.row)).toBeNull()
  })

  it('staff: sign out only, no password or delete', () => {
    setUser(UserRole.DATA_ENTRY)
    withQuery(<AccountGroup />)
    expect(screen.getByText(ar.signOut.row)).toBeTruthy()
    expect(screen.queryByText(ar.privacy.changePassword)).toBeNull()
    expect(screen.queryByText(ar.privacy.deleteAccount)).toBeNull()
  })

  it('consumer and owner accounts: password, sign out and delete', () => {
    setUser(UserRole.USER)
    withQuery(<AccountGroup />)
    fireEvent.press(screen.getByText(ar.privacy.changePassword))
    expect(mockPush).toHaveBeenCalledWith('/privacy/password')
    fireEvent.press(screen.getByText(ar.privacy.deleteAccount))
    expect(mockPush).toHaveBeenCalledWith('/privacy/delete-account')
    expect(screen.getByText(ar.signOut.row)).toBeTruthy()
  })
})

describe('AppearancePicker', () => {
  it('shows the current mode and switches the stored preference from the chooser', () => {
    useThemeStore.setState({ preference: 'system' })
    renderUi(<AppearancePicker />)
    expect(screen.getByText('النظام')).toBeTruthy()
    fireEvent.press(screen.getByText('المظهر'))
    fireEvent.press(screen.getByLabelText('غامق'))
    expect(useThemeStore.getState().preference).toBe('dark')
  })
})

describe('Settings group', () => {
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
