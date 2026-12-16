import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Linking } from 'react-native'
import type { BusinessRole, MyBusiness } from '@hawaleak/types'
import { ThemeProvider } from '@/theme'
import Account from '@/app/(app)/account'
import { api, session } from '@/lib/auth'
import { JS_BUILD, versionLabel } from '@/lib/appVersion'
import { ACCOUNT_TEXT, businessState, categoryLabel, supportWhatsappUrl } from '@/lib/account'
import { accountSecurity } from '@/i18n/accountSecurity'
import { roleLabel } from '@/lib/roles'
import { PROFILE_TEXT } from '@/lib/profile'
import { THEME_KEY, useThemeStore } from '@/store/useThemeStore'
import { useBusinessStore } from '@/store/useBusinessStore'

const mockSetItem = jest.fn(async () => undefined)
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: (...a: unknown[]) => mockSetItem(...(a as [])),
  deleteItemAsync: jest.fn(async () => undefined),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }))

const biz = (role: BusinessRole, over: Record<string, unknown> = {}, id = 'b1'): MyBusiness =>
  ({
    membershipId: `mem-${id}`,
    role,
    placeIds: [],
    version: 1,
    business: {
      id,
      name: 'Pharmacy',
      nameAr: id === 'b1' ? 'صيدلية النور' : 'مطعم الأصيل',
      status: 'ACTIVE',
      verification: 'VERIFIED',
      hiddenAt: null,
      hiddenBy: null,
      businessVersion: 7,
      categorySlug: 'pharmacy',
      branches: [
        { id: 'p1', name: 'Main', nameAr: 'الرئيسي', branchStatus: 'ACTIVE', reopensAt: null },
        { id: 'p2', name: 'Second', nameAr: 'النصر', branchStatus: 'ACTIVE', reopensAt: null },
      ],
      ...over,
    },
  }) as unknown as MyBusiness

const wrap = () => render(<ThemeProvider><Account /></ThemeProvider>)
const mockRouter = () => (require('expo-router') as { useRouter: () => { push: jest.Mock } }).useRouter()

beforeEach(() => {
  jest.restoreAllMocks()
  mockSetItem.mockClear()
  mockRouter().push.mockClear()
  useThemeStore.setState({ preference: 'dark' })
  useBusinessStore.setState({ items: [biz('OWNER')], currentId: 'b1', status: 'ready' })
  jest.spyOn(session, 'getState').mockReturnValue({
    status: 'signedIn',
    session: { accessToken: 't', user: { id: 'u1', role: 'USER', email: null, phone: '+201012345678' } },
  } as ReturnType<typeof session.getState>)
})

describe('account header', () => {
  it('shows the real phone and the role of the current membership', () => {
    wrap()
    expect(screen.getByText(/\+201012345678/)).toBeTruthy()
    expect(screen.getAllByText(roleLabel('OWNER')).length).toBeGreaterThan(0)
  })

  it.each<BusinessRole>(['ADMIN', 'STAFF', 'VIEWER'])('badge follows the API role (%s)', (role) => {
    useBusinessStore.setState({ items: [biz(role)] })
    wrap()
    expect(screen.getByText(roleLabel(role))).toBeTruthy()
  })

  it('has no business section and no role badge while no business is loaded', () => {
    useBusinessStore.setState({ items: [], currentId: null })
    wrap()
    expect(screen.queryByText(ACCOUNT_TEXT.business)).toBeNull()
    expect(screen.getByText(ACCOUNT_TEXT.title)).toBeTruthy()
  })

  it('falls back to a plain label when the session carries no phone', () => {
    jest.spyOn(session, 'getState').mockReturnValue({ status: 'signedOut' })
    wrap()
    expect(screen.getByText(ACCOUNT_TEXT.noPhone)).toBeTruthy()
  })
})

describe('business section', () => {
  it('shows name, category, branch count and state', () => {
    wrap()
    expect(screen.getAllByText('صيدلية النور').length).toBeGreaterThan(1)
    expect(screen.getByText(categoryLabel('pharmacy') as string)).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
    expect(screen.getByText('نشط وموثّق')).toBeTruthy()
  })

  it('shows the team row only to roles that manage members', () => {
    for (const role of ['OWNER', 'ADMIN'] as const) {
      useBusinessStore.setState({ items: [biz(role)] })
      const { unmount } = wrap()
      expect(screen.getByRole('button', { name: ACCOUNT_TEXT.team })).toBeTruthy()
      unmount()
    }
    for (const role of ['BRANCH_MANAGER', 'EDITOR', 'STAFF', 'VIEWER'] as const) {
      useBusinessStore.setState({ items: [biz(role)] })
      const { unmount } = wrap()
      expect(screen.queryByRole('button', { name: ACCOUNT_TEXT.team })).toBeNull()
      unmount()
    }
  })

  it('opens the team tab from the team row', () => {
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.team }))
    expect(mockRouter().push).toHaveBeenCalledWith('/team')
  })

  it('offers a switch only with several businesses, and remembers the pick', () => {
    const { unmount } = wrap()
    expect(screen.queryByRole('button', { name: ACCOUNT_TEXT.switchBusiness })).toBeNull()
    unmount()
    useBusinessStore.setState({ items: [biz('OWNER'), biz('EDITOR', {}, 'b2')] })
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.switchBusiness }))
    fireEvent.press(screen.getByRole('radio', { name: 'مطعم الأصيل' }))
    expect(useBusinessStore.getState().currentId).toBe('b2')
  })

  it('shows registration review states from the API, with the officer note', () => {
    const m = biz('OWNER', {
      status: 'DRAFT',
      registration: { state: 'MORE_INFO_REQUIRED', claimId: 'c1', infoRequest: 'ارفع صورة اللافتة', reason: null },
    })
    useBusinessStore.setState({ items: [m] })
    wrap()
    expect(screen.getByText('مطلوب معلومات إضافية')).toBeTruthy()
    expect(screen.getByText('ارفع صورة اللافتة')).toBeTruthy()
  })

  it('maps every state to a label', () => {
    expect(businessState(biz('OWNER', { status: 'SUSPENDED' })).tone).toBe('warn')
    expect(businessState(biz('OWNER', { verification: 'PENDING' })).label).toContain('قيد المراجعة')
    expect(businessState(biz('OWNER', { registration: { state: 'UNDER_REVIEW', claimId: null, infoRequest: null, reason: null } })).label).toBe('قيد المراجعة')
    expect(businessState(biz('OWNER', { registration: { state: 'REJECTED', claimId: null, infoRequest: null, reason: 'x' } })).detail).toBe('x')
  })

  it('keeps hide and archive for the Owner only', () => {
    useBusinessStore.setState({ items: [biz('ADMIN')] })
    wrap()
    expect(screen.getByRole('button', { name: PROFILE_TEXT.edit })).toBeTruthy()
    expect(screen.queryByRole('button', { name: PROFILE_TEXT.archive })).toBeNull()
  })
})

describe('appearance', () => {
  it('defaults to system when nothing is stored, and a stored choice wins', async () => {
    let fresh: typeof useThemeStore | undefined
    jest.isolateModules(() => {
      fresh = (require('@/store/useThemeStore') as { useThemeStore: typeof useThemeStore }).useThemeStore
    })
    expect(fresh?.getState().preference).toBe('system')
    await fresh?.getState().hydrate() // getItemAsync resolves null
    expect(fresh?.getState().preference).toBe('system')
    const SecureStore = require('expo-secure-store') as { getItemAsync: jest.Mock }
    SecureStore.getItemAsync.mockResolvedValueOnce('dark')
    await fresh?.getState().hydrate()
    expect(fresh?.getState().preference).toBe('dark')
  })

  it('switches at once and saves the choice on the device', () => {
    wrap()
    fireEvent.press(screen.getByRole('radio', { name: ACCOUNT_TEXT.appearanceLight }))
    expect(useThemeStore.getState().preference).toBe('light')
    expect(mockSetItem).toHaveBeenCalledWith(THEME_KEY, 'light')
    fireEvent.press(screen.getByRole('radio', { name: ACCOUNT_TEXT.appearanceSystem }))
    expect(useThemeStore.getState().preference).toBe('system')
  })

  it('reads the saved choice at launch and ignores unknown values', async () => {
    const SecureStore = require('expo-secure-store') as { getItemAsync: jest.Mock }
    SecureStore.getItemAsync.mockResolvedValueOnce('light')
    await useThemeStore.getState().hydrate()
    expect(useThemeStore.getState().preference).toBe('light')
    SecureStore.getItemAsync.mockResolvedValueOnce('purple')
    await useThemeStore.getState().hydrate()
    expect(useThemeStore.getState().preference).toBe('light')
  })
})

describe('sign out and security', () => {
  it('asks first, then ends the server session and forgets it', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ status: 204 })
    const signOut = jest.spyOn(session, 'signOut').mockResolvedValue()
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.signOut }))
    expect(screen.getByText(ACCOUNT_TEXT.signOutMessage)).toBeTruthy()
    expect(signOut).not.toHaveBeenCalled()
    fireEvent.press(screen.getAllByRole('button', { name: ACCOUNT_TEXT.signOut }).slice(-1)[0])
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/auth/logout', undefined, expect.anything())
  })

  it('cancel leaves the user signed in', () => {
    const signOut = jest.spyOn(session, 'signOut').mockResolvedValue()
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.signOut }))
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.cancel }))
    expect(signOut).not.toHaveBeenCalled()
  })

  it('sign out of all devices posts /auth/logout-all, and keeps the session when it fails', async () => {
    const signOut = jest.spyOn(session, 'signOut').mockResolvedValue()
    jest.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline'))
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.logoutAll }))
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.logoutAllConfirm }))
    expect(await screen.findByText(ACCOUNT_TEXT.logoutAllFailed)).toBeTruthy()
    expect(signOut).not.toHaveBeenCalled()

    const post = jest.spyOn(api, 'post').mockResolvedValue({ status: 200, data: { data: { revoked: 2 } } })
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.logoutAllConfirm }))
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/auth/logout-all', undefined, expect.anything())
  })

  it('opens the change-password and delete-account screens from the security group', () => {
    wrap()
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.rows.changePassword }))
    expect(mockRouter().push).toHaveBeenCalledWith('/change-password')
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.rows.deleteAccount }))
    expect(mockRouter().push).toHaveBeenCalledWith('/delete-account')
  })
})

describe('help and about', () => {
  it('opens the WhatsApp support link and the privacy page', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never)
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.whatsapp }))
    expect(open).toHaveBeenCalledWith(supportWhatsappUrl())
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.privacy }))
    expect(open).toHaveBeenLastCalledWith(expect.stringContaining('/privacy'))
  })

  it('shows a notice when a link cannot open', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'))
    wrap()
    fireEvent.press(screen.getByRole('button', { name: ACCOUNT_TEXT.whatsapp }))
    expect(await screen.findByText(ACCOUNT_TEXT.whatsappFailed)).toBeTruthy()
  })

  it('has one privacy entry, and the version footer reads JS_BUILD', () => {
    wrap()
    expect(screen.getAllByText(ACCOUNT_TEXT.privacy)).toHaveLength(1)
    expect(screen.getByText(versionLabel('0.1.0', JS_BUILD))).toBeTruthy()
  })

  it('offers no fake controls: no language or notifications yet', () => {
    wrap()
    for (const word of ['اللغة', 'الإشعارات']) {
      expect(screen.queryByText(new RegExp(word))).toBeNull()
    }
  })
})
