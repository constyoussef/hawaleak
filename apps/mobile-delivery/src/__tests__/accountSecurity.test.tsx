import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { assertParity, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { ThemeProvider } from '@/theme'
import AccountScreen from '@/app/(app)/account'
import AccountPasswordScreen from '@/app/(app)/account-password'
import DeleteAccountScreen from '@/app/(app)/delete-account'
import SignInScreen from '@/app/(auth)/sign-in'
import { accountSecurity, ar, en } from '@/i18n/accountSecurity'
import { api, session } from '@/lib/auth'
import { useRiderStore } from '@/store/useRiderStore'
import { useSessionStore } from '@/store/useSessionStore'
import { task } from '@/__tests__/helpers'

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }))
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}))

const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)
const mockRouter = () =>
  (require('expo-router') as {
    useRouter: () => { push: jest.Mock; back: jest.Mock; replace: jest.Mock; canGoBack: jest.Mock }
  }).useRouter()

const axiosError = (status: number, data: Record<string, unknown>) =>
  Object.assign(new Error('request failed'), {
    isAxiosError: true,
    response: { status, data },
  })

const networkError = () =>
  Object.assign(new Error('Network Error'), {
    isAxiosError: true,
  })

beforeEach(async () => {
  jest.restoreAllMocks()
  const r = mockRouter()
  r.push.mockClear()
  r.back.mockClear()
  r.replace.mockClear()
  r.canGoBack.mockReturnValue(true)
  await useRiderStore.getState().clear()
  useRiderStore.setState({
    profile: { displayName: 'أحمد', status: 'ACTIVE', available: true, availableChangedAt: null, mustChangePassword: false },
  })
  useSessionStore.setState({ status: 'signedIn', notice: null, updateRequired: false, mustChangePassword: false })
})

describe('delivery accountSecurity catalogue', () => {
  it('has key/placeholder parity and all Arabic plural forms', () => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

describe('AccountScreen security navigation', () => {
  it('navigates to /account-password and /delete-account', () => {
    const r = mockRouter()
    wrap(<AccountScreen />)
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.section.changePassword }))
    expect(r.push).toHaveBeenCalledWith('/account-password')
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.section.deleteAccount }))
    expect(r.push).toHaveBeenCalledWith('/delete-account')
  })
})

describe('AccountPasswordScreen', () => {
  it('validates fields before calling POST /rider/auth/password', () => {
    const post = jest.spyOn(api, 'post')
    wrap(<AccountPasswordScreen />)

    fireEvent.press(screen.getByRole('button', { name: accountSecurity.password.submit }))
    expect(screen.getByText(accountSecurity.password.errors.currentRequired)).toBeTruthy()

    fireEvent.changeText(screen.getByLabelText(accountSecurity.password.current), 'oldpass1')
    fireEvent.changeText(screen.getByLabelText(accountSecurity.password.next), 'short')
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.password.submit }))
    expect(screen.getByText(accountSecurity.password.errors.lengthRange)).toBeTruthy()

    fireEvent.changeText(screen.getByLabelText(accountSecurity.password.next), 'oldpass1')
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.password.submit }))
    expect(screen.getByText(accountSecurity.password.errors.sameAsCurrent)).toBeTruthy()

    fireEvent.changeText(screen.getByLabelText(accountSecurity.password.next), 'newpass123')
    fireEvent.changeText(screen.getByLabelText(accountSecurity.password.confirm), 'mismatch123')
    fireEvent.press(screen.getByRole('button', { name: accountSecurity.password.submit }))
    expect(screen.getByText(accountSecurity.password.errors.mismatch)).toBeTruthy()

    expect(post).not.toHaveBeenCalled()
  })

  it('posts /rider/auth/password, clears fields, and handles wrong/same/network errors', async () => {
    const post = jest
      .spyOn(api, 'post')
      .mockResolvedValueOnce({ status: 200, data: { data: { mustChangePassword: false } } })
      .mockRejectedValueOnce(axiosError(400, { message: 'Current password is wrong' }))
      .mockRejectedValueOnce(axiosError(400, { message: 'New password must be different' }))
      .mockRejectedValueOnce(networkError())

    wrap(<AccountPasswordScreen />)
    const fill = (cur: string, next: string) => {
      fireEvent.changeText(screen.getByLabelText(accountSecurity.password.current), cur)
      fireEvent.changeText(screen.getByLabelText(accountSecurity.password.next), next)
      fireEvent.changeText(screen.getByLabelText(accountSecurity.password.confirm), next)
      fireEvent.press(screen.getByRole('button', { name: accountSecurity.password.submit }))
    }

    fill('oldpass1', 'newpass123')
    expect(await screen.findByText(accountSecurity.password.success)).toBeTruthy()
    expect(post).toHaveBeenCalledWith('/rider/auth/password', {
      currentPassword: 'oldpass1',
      newPassword: 'newpass123',
    })
    expect(screen.getByLabelText(accountSecurity.password.current).props.value).toBe('')

    fill('wrong1', 'newpass123')
    expect(await screen.findByText(accountSecurity.password.errors.invalidCurrent)).toBeTruthy()

    fill('same1234', 'same12345')
    expect(await screen.findByText(accountSecurity.password.errors.sameAsCurrent)).toBeTruthy()

    fill('oldpass1', 'newpass123')
    expect(await screen.findByText(accountSecurity.common.network)).toBeTruthy()
  })
})

describe('DeleteAccountScreen', () => {
  it('shows proactive warning when the rider has an active run', () => {
    useRiderStore.setState({ serverTask: task({ status: 'PICKED_UP' }) })
    wrap(<DeleteAccountScreen />)
    expect(screen.getByText(accountSecurity.delete.activeRunHint)).toBeTruthy()
  })

  it('posts /rider/auth/delete via SlideToConfirm or plain Button, signs out, and shows deleted notice on SignIn', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({
      status: 200,
      data: {
        data: {
          deleted: true,
          membershipsRemoved: 0,
          claimsWithdrawn: 0,
          transfersCancelled: 0,
          sessionsRevoked: 1,
          offersDeclined: 1,
        },
      },
    })
    const signOut = jest.spyOn(session, 'signOut').mockImplementation(async () => {
      useSessionStore.setState({ status: 'signedOut' })
    })

    wrap(<DeleteAccountScreen />)
    expect(screen.getByRole('button', { name: accountSecurity.delete.confirmButton }).props.accessibilityState.disabled).toBe(true)

    fireEvent.changeText(screen.getByLabelText(accountSecurity.delete.passwordLabel), 'rider-secret')
    fireEvent(screen.getByRole('adjustable', { name: accountSecurity.delete.slideConfirm }), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    })

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/rider/auth/delete', {
      password: 'rider-secret',
      confirm: true,
    })
    expect(useSessionStore.getState()).toMatchObject({ status: 'signedOut', notice: 'deleted' })

    wrap(<SignInScreen />)
    expect(screen.getByText(accountSecurity.signIn.accountDeleted)).toBeTruthy()
  })

  it('handles ACTIVE_DELIVERY, UNSETTLED_BALANCE, SOLE_OWNER, INVALID_PASSWORD, 429, and network errors', async () => {
    jest
      .spyOn(api, 'post')
      .mockRejectedValueOnce(axiosError(409, { statusCode: 409, code: 'ACTIVE_DELIVERY', message: 'Active' }))
      .mockRejectedValueOnce(axiosError(409, { statusCode: 409, code: 'UNSETTLED_BALANCE', message: 'Balance' }))
      .mockRejectedValueOnce(
        axiosError(409, {
          statusCode: 409,
          code: 'SOLE_OWNER',
          message: 'Owner',
          businesses: [{ id: 'b1', name: 'مطعم الأصيل', status: 'ACTIVE' }],
        }),
      )
      .mockRejectedValueOnce(axiosError(400, { statusCode: 400, code: 'INVALID_PASSWORD', message: 'Wrong' }))
      .mockRejectedValueOnce(axiosError(429, { statusCode: 429, message: 'Rate limited' }))
      .mockRejectedValueOnce(networkError())

    wrap(<DeleteAccountScreen />)
    fireEvent.changeText(screen.getByLabelText(accountSecurity.delete.passwordLabel), 'rider-secret')

    const tapDelete = () =>
      fireEvent.press(screen.getByRole('button', { name: accountSecurity.delete.confirmButton }))

    tapDelete()
    expect(await screen.findByText(accountSecurity.delete.errors.activeDelivery)).toBeTruthy()

    tapDelete()
    expect(await screen.findByText(accountSecurity.delete.errors.unsettledBalance)).toBeTruthy()

    tapDelete()
    expect(await screen.findByText(accountSecurity.delete.errors.soleOwnerTitle)).toBeTruthy()
    expect(screen.getByText('مطعم الأصيل')).toBeTruthy()

    tapDelete()
    expect(await screen.findByText(accountSecurity.delete.errors.invalidPassword)).toBeTruthy()

    tapDelete()
    expect(await screen.findByText(accountSecurity.common.throttled)).toBeTruthy()

    tapDelete()
    expect(await screen.findByText(accountSecurity.common.network)).toBeTruthy()
  })
})
