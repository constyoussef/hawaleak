import axios from 'axios'
import Constants from 'expo-constants'
import {
  CLIENT_APP_HEADER,
  CLIENT_SUPPORTS_HEADER,
  SUPPORTS_CATEGORIES,
  SUPPORTS_REFRESH,
  type AuthResponse,
  type MyBusiness,
  type OwnerLoginInput,
  type RefreshInput,
} from '@hawaleak/types'
import { appVersionHeader, createApiClient } from '@hawaleak/api-client'
import { createRefresher, createSession } from '@hawaleak/auth-core'
import { getBusinessAuth } from '@/i18n/businessAuth'
import { JS_BUILD } from '@/lib/appVersion'
import { secureTokenStore } from '@/lib/secureTokenStore'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useSessionStore } from '@/store/useSessionStore'

/** The API sees this app as `business` (ADR-047), never as the consumer app. */
export const CLIENT_APP = 'business'

export const session = createSession({ store: secureTokenStore })

/** The one HTTP client of this app. */
export const api = createApiClient({
  // The localhost fallback is dev-only, so release bundles never carry it.
  baseURL:
    process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? 'http://localhost:4700' : ''),
  appVersion: appVersionHeader(Constants.expoConfig?.version, JS_BUILD),
  getAccessToken: () => {
    const s = session.getState()
    return s.status === 'signedIn' ? s.session.accessToken : null
  },
  refresh: () => refreshSession(),
  onSessionOver: () => session.sessionOver(),
  onUpdateRequired: () => useSessionStore.setState({ updateRequired: true }),
})
api.defaults.headers.common[CLIENT_APP_HEADER] = CLIENT_APP
// Short access token plus a rotating refresh token, as the consumer app asks.
// Owner routes hide category-era places from clients that don't declare `categories`.
api.defaults.headers.common[CLIENT_SUPPORTS_HEADER] = `${SUPPORTS_CATEGORIES},${SUPPORTS_REFRESH}`

const refreshSession = createRefresher({
  getRefreshToken: () => {
    const s = session.getState()
    return s.status === 'signedIn' ? (s.session.refreshToken ?? null) : null
  },
  post: async (refreshToken) =>
    (
      await api.post<AuthResponse>('/auth/refresh', {
        refreshToken,
      } satisfies RefreshInput)
    ).data.data,
  save: (issued) => session.refreshed(issued),
})

// Keep the screens' view of the session in step with the session itself.
session.subscribe((state) => {
  if (state.status === 'signedIn')
    useSessionStore.setState({ status: 'signedIn', notice: null })
  else {
    // Signed out or expired: the next account must not inherit this one's business.
    useBusinessStore.getState().clear()
    if (state.status === 'expired')
      useSessionStore.setState({ status: 'signedOut', notice: 'expired' })
    else useSessionStore.setState({ status: 'signedOut' })
  }
})

/** Launch: read the stored session, then let routing decide. Never throws. */
export async function restoreSession(): Promise<void> {
  try {
    await session.restore()
  } catch {
    // Unreadable storage is the same as no session.
  }
  if (session.getState().status === 'signedIn')
    await useBusinessStore.getState().hydrate()
  useSessionStore.setState({
    status: session.getState().status === 'signedIn' ? 'signedIn' : 'signedOut',
  })
}

export type SignInFailure =
  | 'credentials'
  | 'notOwner'
  | 'noBusiness'
  | 'throttled'
  | 'network'
  | 'update'
  | 'unknown'

export type SignInResult = { ok: true } | { ok: false; reason: SignInFailure }

const arAuth = getBusinessAuth('ar')

export const NO_BUSINESS_MESSAGE = arAuth.signInErrors.noBusiness

/** Inline message for each way sign-in can fail (compatibility export). */
export const SIGN_IN_ERRORS: Record<SignInFailure, string> = arAuth.signInErrors

/** Arabic keyboards type Arabic-Indic digits; the API expects Latin digits. */
export const normalizeDigits = (text: string): string =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim()

function failureOf(error: unknown): SignInFailure {
  if (!axios.isAxiosError(error)) return 'unknown'
  if (!error.response) return 'network'
  switch (error.response.status) {
    case 401:
      return 'credentials'
    case 403:
      return 'notOwner'
    case 426:
      return 'update'
    case 429:
      return 'throttled'
    default:
      return 'unknown'
  }
}

/**
 * Owner sign-in (POST /auth/owner/login), then the membership check: an
 * account with no business never gets a stored session here.
 */
export async function signIn(
  phone: string,
  password: string,
): Promise<SignInResult> {
  let issued: AuthResponse['data']
  try {
    issued = (
      await api.post<AuthResponse>('/auth/owner/login', {
        phone: normalizeDigits(phone),
        password,
      } satisfies OwnerLoginInput)
    ).data.data
  } catch (e) {
    return { ok: false, reason: failureOf(e) }
  }

  const auth = { headers: { Authorization: `Bearer ${issued.accessToken}` } }
  const endServerSession = () =>
    api.post('/auth/logout', undefined, { ...auth, timeout: 5_000 }).catch(() => undefined)

  let count: number
  try {
    count = (await api.get<{ items: MyBusiness[] }>('/me/businesses', auth)).data.items.length
  } catch (e) {
    // A plain USER (signed up, nothing approved yet) gets 403 here: no business.
    if (axios.isAxiosError(e) && e.response?.status === 403) count = 0
    else {
      await endServerSession()
      return { ok: false, reason: failureOf(e) }
    }
  }

  if (count === 0) {
    // Not a member of anything: end the server session we just opened and keep nothing.
    await endServerSession()
    useSessionStore.setState({ status: 'signedOut', notice: 'noBusiness' })
    return { ok: false, reason: 'noBusiness' }
  }

  await session.signIn(issued)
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

/** Sign out everywhere (POST /auth/logout-all). Throws when the server could not be reached, so nothing is forgotten locally. */
export async function logoutAll(): Promise<void> {
  await api.post('/auth/logout-all', undefined, { timeout: 8_000 })
  await session.signOut()
}

export type InviteFailure =
  | 'code'
  | 'credentials'
  | 'alreadyMember'
  | 'throttled'
  | 'network'
  | 'update'
  | 'unknown'

export type InviteResult = { ok: true } | { ok: false; reason: InviteFailure }

/** Inline message for each way accepting an invite can fail (compatibility export). */
export const INVITE_ERRORS: Record<InviteFailure, string> = arAuth.inviteErrors

function inviteFailureOf(error: unknown): InviteFailure {
  if (!axios.isAxiosError(error)) return 'unknown'
  if (!error.response) return 'network'
  switch (error.response.status) {
    case 400:
      return 'code'
    case 401:
      return 'credentials'
    case 409:
      return 'alreadyMember'
    case 426:
      return 'update'
    case 429:
      return 'throttled'
    default:
      return 'unknown'
  }
}

/**
 * Join a business with an invite code (POST /auth/invite/accept). The body is
 * the same as a claim: code, phone, password. A new phone creates the account
 * with that password; an existing owner account must give its own password.
 * The response is a normal session, stored the same way as sign-in.
 */
export async function acceptInvite(
  code: string,
  phone: string,
  password: string,
): Promise<InviteResult> {
  let issued: AuthResponse['data']
  try {
    issued = (
      await api.post<AuthResponse>('/auth/invite/accept', {
        code: normalizeDigits(code),
        phone: normalizeDigits(phone),
        password,
      })
    ).data.data
  } catch (e) {
    return { ok: false, reason: inviteFailureOf(e) }
  }
  // Load the businesses before the app opens, so the first screen is not empty.
  try {
    const res = await api.get<{ items: MyBusiness[] }>('/me/businesses', {
      headers: { Authorization: `Bearer ${issued.accessToken}` },
    })
    useBusinessStore.getState().setItems(res.data.items)
  } catch {
    // The signed-in layout loads them again.
  }
  await session.signIn(issued)
  return { ok: true }
}
