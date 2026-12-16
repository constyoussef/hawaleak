import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { Linking } from 'react-native'
import type { BusinessRole, MyBusiness } from '@hawaleak/types'
import { assertParity, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { ThemeProvider } from '@/theme'
import ChangePasswordScreen from '@/app/(app)/change-password'
import DeleteAccountScreen from '@/app/(app)/delete-account'
import SignIn from '@/app/(auth)/sign-in'
import { accountSecurity, ar, en } from '@/i18n/accountSecurity'
import { supportWhatsappUrl } from '@/lib/account'
import { api, session } from '@/lib/auth'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useSessionStore } from '@/store/useSessionStore'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}))

const biz = (role: BusinessRole, status = 'ACTIVE', id = 'b1'): MyBusiness =>
  ({
    membershipId: `mem-${id}`,
    role,
    placeIds: [],
    version: 1,
    business: {
      id,
      name: 'Pharmacy',
      nameAr: 'صيدلية النور',
      status,
      verification: 'VERIFIED',
      hiddenAt: null,
      hiddenBy: null,
      businessVersion: 1,
      categorySlug: 'pharmacy',
      branches: [],
    },
  }) as unknown as MyBusiness

const wrap = (ui: React.ReactElement) =>
  render(<ThemeProvider>{ui}</ThemeProvider>)
const mockRouter = () =>
  (
    require('expo-router') as {
      useRouter: () => {
        push: jest.Mock
        back: jest.Mock
        replace: jest.Mock
        canGoBack: jest.Mock
      }
    }
  ).useRouter()

const axiosError = (status: number, data: Record<string, unknown>) =>
  Object.assign(new Error('request failed'), {
    isAxiosError: true,
    response: { status, data },
  })

const networkError = () =>
  Object.assign(new Error('Network Error'), {
    isAxiosError: true,
  })

beforeEach(() => {
  jest.restoreAllMocks()
  const r = mockRouter()
  r.push.mockClear()
  r.back.mockClear()
  r.replace.mockClear()
  r.canGoBack.mockReturnValue(true)
  useBusinessStore.setState({ items: [], currentId: null, status: 'ready' })
  useSessionStore.setState({
    status: 'signedIn',
    notice: null,
    updateRequired: false,
  })
})

describe('accountSecurity catalogue', () => {
  it('has key/placeholder parity and all Arabic plural forms', () => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

describe('ChangePasswordScreen', () => {
  it('validates empty current, length range, unchanged, and mismatch before calling the API', async () => {
    const post = jest.spyOn(api, 'post')
    wrap(<ChangePasswordScreen />)

    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )
    expect(
      screen.getByText(accountSecurity.password.errors.currentRequired),
    ).toBeTruthy()

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.current),
      'oldpass1',
    )
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.next),
      'short',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )
    expect(
      screen.getByText(accountSecurity.password.errors.lengthRange),
    ).toBeTruthy()

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.next),
      'a'.repeat(73),
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )
    expect(
      screen.getByText(accountSecurity.password.errors.lengthRange),
    ).toBeTruthy()

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.next),
      'oldpass1',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )
    expect(
      screen.getByText(accountSecurity.password.errors.sameAsCurrent),
    ).toBeTruthy()

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.next),
      'newpass123',
    )
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.confirm),
      'different123',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )
    expect(
      screen.getByText(accountSecurity.password.errors.mismatch),
    ).toBeTruthy()

    expect(post).not.toHaveBeenCalled()
  })

  it('posts /account/password, clears fields, and handles 0 vs multiple revoked sessions', async () => {
    const post = jest
      .spyOn(api, 'post')
      .mockResolvedValueOnce({
        status: 200,
        data: { data: { sessionsRevoked: 0 } },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: { data: { sessionsRevoked: 3 } },
      })
    wrap(<ChangePasswordScreen />)

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.current),
      'oldpass1',
    )
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.next),
      'newpass123',
    )
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.confirm),
      'newpass123',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )

    expect(
      await screen.findByText(accountSecurity.password.successNoOthers),
    ).toBeTruthy()
    expect(post).toHaveBeenCalledWith('/account/password', {
      currentPassword: 'oldpass1',
      newPassword: 'newpass123',
    })
    expect(
      screen.getByLabelText(accountSecurity.password.current).props.value,
    ).toBe('')
    expect(
      screen.getByLabelText(accountSecurity.password.next).props.value,
    ).toBe('')
    expect(
      screen.getByLabelText(accountSecurity.password.confirm).props.value,
    ).toBe('')

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.current),
      'newpass123',
    )
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.next),
      'newerpass456',
    )
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.password.confirm),
      'newerpass456',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.password.submit }),
    )

    expect(
      await screen.findByText(
        accountSecurity.password.successRevoked({ count: 3 }),
      ),
    ).toBeTruthy()
  })

  it('shows inline error on INVALID_PASSWORD without signing out, and maps other API errors', async () => {
    const signOut = jest.spyOn(session, 'signOut')
    jest
      .spyOn(api, 'post')
      .mockRejectedValueOnce(
        axiosError(400, {
          statusCode: 400,
          code: 'INVALID_PASSWORD',
          message: 'Password is wrong',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(400, {
          statusCode: 400,
          code: 'PASSWORD_UNCHANGED',
          message: 'Same',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(403, {
          statusCode: 403,
          code: 'INTERNAL_ACCOUNT',
          message: 'Staff',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(429, { statusCode: 429, message: 'Throttled' }),
      )
      .mockRejectedValueOnce(networkError())

    wrap(<ChangePasswordScreen />)
    const fillAndSubmit = () => {
      fireEvent.changeText(
        screen.getByLabelText(accountSecurity.password.current),
        'oldpass1',
      )
      fireEvent.changeText(
        screen.getByLabelText(accountSecurity.password.next),
        'newpass123',
      )
      fireEvent.changeText(
        screen.getByLabelText(accountSecurity.password.confirm),
        'newpass123',
      )
      fireEvent.press(
        screen.getByRole('button', { name: accountSecurity.password.submit }),
      )
    }

    fillAndSubmit()
    expect(
      await screen.findByText(accountSecurity.password.errors.invalidCurrent),
    ).toBeTruthy()
    expect(signOut).not.toHaveBeenCalled()

    fillAndSubmit()
    expect(
      await screen.findByText(accountSecurity.password.errors.sameAsCurrent),
    ).toBeTruthy()

    fillAndSubmit()
    expect(
      await screen.findByText(accountSecurity.common.internalAccount),
    ).toBeTruthy()

    fillAndSubmit()
    expect(
      await screen.findByText(accountSecurity.common.throttled),
    ).toBeTruthy()

    fillAndSubmit()
    expect(await screen.findByText(accountSecurity.common.network)).toBeTruthy()
  })

  it('navigates back or replaces with /account when no history exists', () => {
    const r = mockRouter()
    wrap(<ChangePasswordScreen />)
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.common.back }),
    )
    expect(r.back).toHaveBeenCalledTimes(1)

    r.canGoBack.mockReturnValue(false)
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.common.back }),
    )
    expect(r.replace).toHaveBeenCalledWith('/account')
  })
})

describe('DeleteAccountScreen', () => {
  it('shows proactive warning when the store has a non-archived OWNER business', () => {
    useBusinessStore.setState({
      items: [biz('OWNER', 'ACTIVE')],
      currentId: 'b1',
    })
    wrap(<DeleteAccountScreen />)
    expect(screen.getByText(accountSecurity.delete.summaryTitle)).toBeTruthy()
    expect(screen.getByText(accountSecurity.delete.localOwnerHint)).toBeTruthy()
  })

  it('confirms through ConfirmSheet, posts /account/delete, signs out with deleted notice, and shows it on SignIn', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({
      status: 200,
      data: {
        data: {
          deleted: true,
          membershipsRemoved: 1,
          claimsWithdrawn: 0,
          transfersCancelled: 0,
          sessionsRevoked: 1,
        },
      },
    })
    const signOut = jest
      .spyOn(session, 'signOut')
      .mockImplementation(async () => {
        useSessionStore.setState({ status: 'signedOut' })
      })

    wrap(<DeleteAccountScreen />)
    expect(
      screen.getByRole('button', { name: accountSecurity.delete.submit }).props
        .accessibilityState.disabled,
    ).toBe(true)

    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.delete.passwordLabel),
      'secret123',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.delete.submit }),
    )
    expect(screen.getByText(accountSecurity.delete.confirmMessage)).toBeTruthy()
    expect(post).not.toHaveBeenCalled()

    fireEvent.press(
      screen.getByRole('button', {
        name: accountSecurity.delete.confirmAction,
      }),
    )
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))

    expect(post).toHaveBeenCalledWith('/account/delete', {
      password: 'secret123',
      confirm: true,
    })
    expect(useSessionStore.getState()).toMatchObject({
      status: 'signedOut',
      notice: 'deleted',
    })

    wrap(<SignIn />)
    expect(screen.getByText(accountSecurity.signIn.accountDeleted)).toBeTruthy()
  })

  it('shows blocking businesses for SOLE_OWNER (active -> team, suspended -> WhatsApp support)', async () => {
    jest.spyOn(api, 'post').mockRejectedValueOnce(
      axiosError(409, {
        statusCode: 409,
        code: 'SOLE_OWNER',
        message: 'Transfer ownership',
        businesses: [
          { id: 'b1', name: 'صيدلية النور', status: 'ACTIVE' },
          { id: 'b2', name: 'كافيه القمر', status: 'SUSPENDED' },
        ],
      }),
    )
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never)

    wrap(<DeleteAccountScreen />)
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.delete.passwordLabel),
      'secret123',
    )
    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.delete.submit }),
    )
    fireEvent.press(
      screen.getByRole('button', {
        name: accountSecurity.delete.confirmAction,
      }),
    )

    expect(
      await screen.findByText(accountSecurity.delete.soleOwnerTitle),
    ).toBeTruthy()
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(screen.getByText('كافيه القمر')).toBeTruthy()
    expect(
      screen.getByText(accountSecurity.delete.soleOwnerActiveHint),
    ).toBeTruthy()
    expect(
      screen.getByText(accountSecurity.delete.soleOwnerSuspendedHint),
    ).toBeTruthy()

    fireEvent.press(
      screen.getByRole('button', { name: accountSecurity.delete.openTeam }),
    )
    expect(mockRouter().push).toHaveBeenCalledWith('/team')

    fireEvent.press(
      screen.getByRole('button', {
        name: accountSecurity.common.contactSupport,
      }),
    )
    expect(open).toHaveBeenCalledWith(supportWhatsappUrl())
  })

  it('handles ACTIVE_DELIVERY, UNSETTLED_BALANCE, RIDER_ACCOUNT, INVALID_PASSWORD, INTERNAL_ACCOUNT, 429, and network errors', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never)
    jest
      .spyOn(api, 'post')
      .mockRejectedValueOnce(
        axiosError(409, {
          statusCode: 409,
          code: 'ACTIVE_DELIVERY',
          message: 'Active delivery',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(409, {
          statusCode: 409,
          code: 'UNSETTLED_BALANCE',
          message: 'Unsettled',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(409, {
          statusCode: 409,
          code: 'RIDER_ACCOUNT',
          message: 'Rider',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(400, {
          statusCode: 400,
          code: 'INVALID_PASSWORD',
          message: 'Wrong',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(403, {
          statusCode: 403,
          code: 'INTERNAL_ACCOUNT',
          message: 'Staff',
        }),
      )
      .mockRejectedValueOnce(
        axiosError(429, { statusCode: 429, message: 'Rate limited' }),
      )
      .mockRejectedValueOnce(networkError())

    wrap(<DeleteAccountScreen />)
    fireEvent.changeText(
      screen.getByLabelText(accountSecurity.delete.passwordLabel),
      'secret123',
    )

    const confirmDelete = () => {
      fireEvent.press(
        screen.getByRole('button', { name: accountSecurity.delete.submit }),
      )
      fireEvent.press(
        screen.getByRole('button', {
          name: accountSecurity.delete.confirmAction,
        }),
      )
    }

    confirmDelete()
    expect(
      await screen.findByText(accountSecurity.delete.activeDelivery),
    ).toBeTruthy()

    confirmDelete()
    expect(
      await screen.findByText(accountSecurity.delete.unsettledBalance),
    ).toBeTruthy()

    confirmDelete()
    expect(
      await screen.findByText(accountSecurity.delete.riderAccount),
    ).toBeTruthy()
    fireEvent.press(
      screen.getByRole('button', {
        name: accountSecurity.common.contactSupport,
      }),
    )
    expect(open).toHaveBeenCalledWith(supportWhatsappUrl())

    confirmDelete()
    expect(
      await screen.findByText(accountSecurity.delete.invalidPassword),
    ).toBeTruthy()

    confirmDelete()
    expect(
      await screen.findByText(accountSecurity.common.internalAccount),
    ).toBeTruthy()

    confirmDelete()
    expect(
      await screen.findByText(accountSecurity.common.throttled),
    ).toBeTruthy()

    confirmDelete()
    expect(await screen.findByText(accountSecurity.common.network)).toBeTruthy()
  })
})
