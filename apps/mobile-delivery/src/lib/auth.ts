import axios from 'axios'
import {
  type AuthResponse,
  type RiderAuthResponse,
  type RiderLoginInput,
  type RiderPasswordInput,
} from '@hawaleak/types'
import { api, httpStatus, session } from '@/lib/api'
import { fetchMe } from '@/lib/riderApi'
import { SIGN_IN_ERRORS, STR, type SignInFailure } from '@/lib/strings'
import { useRiderStore } from '@/store/useRiderStore'
import { useSessionStore } from '@/store/useSessionStore'

export { api, session, SIGN_IN_ERRORS }

// Keep the screens' view of the session in step with the session itself.
session.subscribe((state) => {
  if (state.status === 'signedIn') {
    useSessionStore.setState({ status: 'signedIn', notice: null })
  } else {
    // Signed out or expired: the next rider must not inherit this one's queue.
    void useRiderStore.getState().clear()
    useSessionStore.setState({ mustChangePassword: false })
    if (state.status === 'expired')
      useSessionStore.setState({ status: 'signedOut', notice: 'expired' })
    else useSessionStore.setState({ status: 'signedOut' })
  }
})

/** Launch: read the stored session, learn whether the password gate is up, then let routing decide. Never throws. */
export async function restoreSession(): Promise<void> {
  try {
    await session.restore()
  } catch {
    // Unreadable storage is the same as no session.
  }
  const signedIn = session.getState().status === 'signedIn'
  if (signedIn) {
    try {
      const me = await fetchMe()
      useSessionStore.setState({ mustChangePassword: me.mustChangePassword })
    } catch {
      // Offline: a 403 PASSWORD_CHANGE_REQUIRED on the next call still routes there.
    }
  }
  useSessionStore.setState({ status: signedIn ? 'signedIn' : 'signedOut' })
}

export type SignInResult =
  | { ok: true; mustChangePassword: boolean }
  | { ok: false; reason: SignInFailure }

export const normalizeDigits = (text: string): string =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim()

function failureOf(error: unknown): SignInFailure {
  switch (httpStatus(error)) {
    case 'network':
      return 'network'
    case 400:
    case 401:
    case 403:
      return 'credentials'
    case 426:
      return 'update'
    case 429:
      return 'throttled'
    default:
      return 'unknown'
  }
}

/** Rider sign-in (POST /rider/auth/login). The server sets the audience. */
export async function signIn(
  phone: string,
  password: string,
): Promise<SignInResult> {
  let issued: RiderAuthResponse['data']
  try {
    issued = (
      await api.post<RiderAuthResponse>('/rider/auth/login', {
        phone: normalizeDigits(phone),
        password,
      } satisfies RiderLoginInput)
    ).data.data
  } catch (e) {
    return { ok: false, reason: failureOf(e) }
  }
  const { mustChangePassword, ...tokens } = issued
  // Set before the session flips so the layout never flashes the home screen.
  useSessionStore.setState({ mustChangePassword })
  await session.signIn(tokens as AuthResponse['data'])
  return { ok: true, mustChangePassword }
}

export type PasswordFailure = 'wrong' | 'same' | 'network' | 'unknown'
export const PASSWORD_ERRORS: Record<PasswordFailure, string> = {
  wrong: STR.passwordWrong,
  same: STR.passwordSame,
  network: SIGN_IN_ERRORS.network,
  unknown: SIGN_IN_ERRORS.unknown,
}

/** POST /rider/auth/password. The server keeps this session and revokes the others. */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: true } | { ok: false; reason: PasswordFailure }> {
  try {
    await api.post('/rider/auth/password', {
      currentPassword,
      newPassword,
    } satisfies RiderPasswordInput)
  } catch (e) {
    if (httpStatus(e) === 'network') return { ok: false, reason: 'network' }
    if (axios.isAxiosError(e) && e.response?.status === 400) {
      const msg = JSON.stringify(e.response.data ?? '')
      return { ok: false, reason: /different/i.test(msg) ? 'same' : 'wrong' }
    }
    return { ok: false, reason: 'unknown' }
  }
  useSessionStore.setState({ mustChangePassword: false })
  return { ok: true }
}

/** Sign out: end this device's session on the server (best effort), then forget it. */
export async function logout(): Promise<void> {
  if (session.getState().status === 'signedIn') {
    await api
      .post('/auth/logout', undefined, { timeout: 5_000 })
      .catch(() => undefined)
  }
  await session.signOut()
}
