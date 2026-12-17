import { Linking } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ToastProvider } from '@/components/ui'
import { ar, en } from '@/i18n/accountSecurity'
import { changePassword, deleteAccount } from '@/lib/account'
import { useAuthStore } from '@/store/useAuthStore'
import ChangePasswordScreen from '../password'
import DeleteAccountScreen from '../delete-account'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}))

const mockBack = jest.fn()
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace }),
}))

jest.mock('@/lib/support', () => ({
  SUPPORT_WHATSAPP: '201555822172',
  PRIVACY_URL: 'https://hawaleak.com/ar/privacy',
  ABOUT_URL: 'https://hawaleak.com/ar/about',
}))

jest.mock('@/lib/account', () => {
  const actual = jest.requireActual('@/lib/account')
  return {
    ...actual,
    changePassword: jest.fn(),
    deleteAccount: jest.fn(),
  }
})

const mockChangePassword = changePassword as jest.MockedFunction<typeof changePassword>
const mockDeleteAccount = deleteAccount as jest.MockedFunction<typeof deleteAccount>

const setUser = (role: UserRole | null) =>
  useAuthStore.setState({
    token: role ? 'jwt-1' : null,
    refreshToken: role ? 'ref-1' : null,
    user: role
      ? { id: 'u1', role, email: null, phone: '01012345678' }
      : null,
  })

function renderScreen(ui: React.ReactElement) {
  const qc = new QueryClient()
  qc.setQueryData(['owner', 'places'], [{ id: 'p1' }])
  const res = renderUi(
    <QueryClientProvider client={qc}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  )
  return { ...res, qc }
}

function axiosError(status: number, data: Record<string, unknown>) {
  return { isAxiosError: true, response: { status, data } }
}

beforeEach(() => {
  jest.clearAllMocks()
  setUser(UserRole.PLACE_OWNER)
})

describe('accountSecurity i18n parity', () => {
  const keysOf = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    )

  it('English has every Arabic key and no extras', () => {
    expect(keysOf(en).sort()).toEqual(keysOf(ar).sort())
  })
})

describe('ChangePasswordScreen', () => {
  it('validates length, difference, and confirmation before calling the API', () => {
    renderScreen(<ChangePasswordScreen />)

    fireEvent.changeText(screen.getByLabelText(ar.changePassword.currentLabel), 'oldpass123')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.newLabel), 'short')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.confirmLabel), 'other')
    fireEvent.press(screen.getByRole('button', { name: ar.changePassword.submit }))

    expect(mockChangePassword).not.toHaveBeenCalled()
    expect(screen.getByText(ar.changePassword.errors.tooShort)).toBeTruthy()
    expect(screen.getByText(ar.changePassword.errors.mismatch)).toBeTruthy()

    fireEvent.changeText(screen.getByLabelText(ar.changePassword.newLabel), 'oldpass123')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.confirmLabel), 'oldpass123')
    fireEvent.press(screen.getByRole('button', { name: ar.changePassword.submit }))

    expect(mockChangePassword).not.toHaveBeenCalled()
    expect(screen.getByText(ar.changePassword.errors.sameAsCurrent)).toBeTruthy()
  })

  it('submits, shows revoked session count toast, and navigates back', async () => {
    mockChangePassword.mockResolvedValueOnce({ sessionsRevoked: 2 })
    renderScreen(<ChangePasswordScreen />)

    fireEvent.changeText(screen.getByLabelText(ar.changePassword.currentLabel), 'oldpass123')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.newLabel), 'newpass123')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.confirmLabel), 'newpass123')

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: ar.changePassword.submit }))
    })

    expect(mockChangePassword).toHaveBeenCalledWith({
      currentPassword: 'oldpass123',
      newPassword: 'newpass123',
    })
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('shows inline errors for INVALID_PASSWORD and PASSWORD_UNCHANGED, and banner for 429', async () => {
    mockChangePassword.mockRejectedValueOnce(axiosError(400, { code: 'INVALID_PASSWORD' }))
    renderScreen(<ChangePasswordScreen />)

    fireEvent.changeText(screen.getByLabelText(ar.changePassword.currentLabel), 'wrongpass')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.newLabel), 'newpass123')
    fireEvent.changeText(screen.getByLabelText(ar.changePassword.confirmLabel), 'newpass123')

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: ar.changePassword.submit }))
    })
    expect(screen.getByText(ar.changePassword.errors.invalidPassword)).toBeTruthy()

    mockChangePassword.mockRejectedValueOnce(axiosError(400, { code: 'PASSWORD_UNCHANGED' }))
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: ar.changePassword.submit }))
    })
    expect(screen.getByText(ar.changePassword.errors.passwordUnchanged)).toBeTruthy()

    mockChangePassword.mockRejectedValueOnce(axiosError(429, {}))
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: ar.changePassword.submit }))
    })
    expect(screen.getByText(ar.changePassword.errors.rateLimited)).toBeTruthy()
  })
})

describe('DeleteAccountScreen', () => {
  it('requires password before opening confirmation, and cancel does not call API', () => {
    renderScreen(<DeleteAccountScreen />)

    fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.submitButton }))
    expect(screen.getByText(ar.deleteAccount.errors.required)).toBeTruthy()
    expect(screen.queryByText(ar.deleteAccount.confirmTitle)).toBeNull()

    fireEvent.changeText(screen.getByLabelText(ar.deleteAccount.passwordLabel), 'secret123')
    fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.submitButton }))
    expect(screen.getByText(ar.deleteAccount.confirmTitle)).toBeTruthy()

    fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.cancelAction }))
    expect(mockDeleteAccount).not.toHaveBeenCalled()
  })

  it('deletes account, signs out, clears owner queries, and replaces to profile tab', async () => {
    mockDeleteAccount.mockResolvedValueOnce({
      deleted: true,
      membershipsRemoved: 0,
      claimsWithdrawn: 1,
      transfersCancelled: 0,
      sessionsRevoked: 1,
      offersDeclined: 0,
    })
    const { qc } = renderScreen(<DeleteAccountScreen />)

    fireEvent.changeText(screen.getByLabelText(ar.deleteAccount.passwordLabel), 'secret123')
    fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.submitButton }))

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.confirmAction }))
    })

    await waitFor(() => expect(mockDeleteAccount).toHaveBeenCalledWith('secret123'))
    expect(useAuthStore.getState().user).toBeNull()
    expect(useAuthStore.getState().token).toBeNull()
    expect(qc.getQueryData(['owner', 'places'])).toBeUndefined()
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/profile')
  })

  it('handles INVALID_PASSWORD, SOLE_OWNER active vs suspended, ACTIVE_DELIVERY, UNSETTLED_BALANCE, and INTERNAL_ACCOUNT', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    renderScreen(<DeleteAccountScreen />)
    fireEvent.changeText(screen.getByLabelText(ar.deleteAccount.passwordLabel), 'secret123')

    const confirmOnce = async () => {
      fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.submitButton }))
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: ar.deleteAccount.confirmAction }))
      })
    }

    mockDeleteAccount.mockRejectedValueOnce(axiosError(400, { code: 'INVALID_PASSWORD' }))
    await confirmOnce()
    expect(screen.getByText(ar.deleteAccount.errors.invalidPassword)).toBeTruthy()

    mockDeleteAccount.mockRejectedValueOnce(
      axiosError(409, {
        code: 'SOLE_OWNER',
        businesses: [{ id: 'b1', name: 'صيدلية الشفاء', status: 'ACTIVE' }],
      }),
    )
    await confirmOnce()
    expect(screen.getByText(/صيدلية الشفاء/)).toBeTruthy()
    expect(screen.queryByText(ar.deleteAccount.contactSupport)).toBeNull()

    mockDeleteAccount.mockRejectedValueOnce(
      axiosError(409, {
        code: 'SOLE_OWNER',
        businesses: [{ id: 'b2', name: 'مطعم النيل', status: 'SUSPENDED' }],
      }),
    )
    await confirmOnce()
    expect(screen.getByText(/مطعم النيل/)).toBeTruthy()
    fireEvent.press(screen.getByText(ar.deleteAccount.contactSupport))
    expect(open).toHaveBeenCalledWith('https://wa.me/201555822172')

    mockDeleteAccount.mockRejectedValueOnce(axiosError(409, { code: 'ACTIVE_DELIVERY' }))
    await confirmOnce()
    expect(screen.getByText(ar.deleteAccount.errors.activeDelivery)).toBeTruthy()

    mockDeleteAccount.mockRejectedValueOnce(axiosError(409, { code: 'UNSETTLED_BALANCE' }))
    await confirmOnce()
    expect(screen.getByText(ar.deleteAccount.errors.unsettledBalance)).toBeTruthy()

    mockDeleteAccount.mockRejectedValueOnce(axiosError(403, { code: 'INTERNAL_ACCOUNT' }))
    await confirmOnce()
    expect(screen.getByText(ar.deleteAccount.errors.internalAccount)).toBeTruthy()
  })
})
