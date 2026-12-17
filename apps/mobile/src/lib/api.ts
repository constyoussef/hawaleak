import axios, { type InternalAxiosRequestConfig } from 'axios'
import Constants from 'expo-constants'
import {
  CLIENT_SUPPORTS_HEADER,
  SUPPORTS_CATEGORIES,
  SUPPORTS_REFRESH,
  type AuthResponse,
  type RefreshInput,
} from '@hawaleak/types'
import { useAuthStore } from '@/store/useAuthStore'
import { useUpdateGate } from '@/store/useUpdateGate'
import { APP_VERSION_HEADER, appVersionHeader, isUpdateRequired } from '@/lib/appVersion'
import { createRefresher } from '@/lib/refresh'

/**
 * The one HTTP client (architecture.md: never call fetch directly).
 * Local dev: the iOS simulator reaches the host at localhost; the Android
 * emulator needs http://10.0.2.2:4700 (or `adb reverse tcp:4700 tcp:4700`).
 */
export const api = axios.create({
  // The localhost fallback is dev-only, so it is stripped from release
  // bundles (the OTA dry-run fails on any localhost:4700 in the bundle).
  baseURL:
    process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? 'http://localhost:4700' : ''),
  timeout: 15_000,
})

const versionHeader = appVersionHeader(Constants.expoConfig?.version)

// Attach the app version (M1.1 gate) and the signed-in token (staff or owner).
api.interceptors.request.use((config) => {
  config.headers[APP_VERSION_HEADER] = versionHeader
  // This build draws categories from data (M1.2), so the API may send places
  // whose category has no legacy `type`; and it refreshes sessions (P1.2), so
  // sign-ins get a 15-minute token plus a refresh token.
  config.headers[CLIENT_SUPPORTS_HEADER] = `${SUPPORTS_CATEGORIES},${SUPPORTS_REFRESH}`
  const token = useAuthStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/** One refresh at a time; see lib/refresh.ts. */
const refreshSession = createRefresher({
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  post: async (refreshToken) =>
    (
      await api.post<AuthResponse>('/auth/refresh', {
        refreshToken,
      } satisfies RefreshInput)
    ).data.data,
  save: async ({ accessToken, user, refreshToken }) => {
    // Signed out while the refresh was running: don't bring the session back.
    if (!useAuthStore.getState().token) return
    await useAuthStore.getState().setSession(accessToken, user, refreshToken)
  },
})

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean }

const bearer = (config: RetriableConfig) =>
  String(config.headers?.Authorization ?? '').replace(/^Bearer /, '')

/**
 * A 401 refreshes the session once and retries the request; the user is
 * signed out only when the session is really over (refresh refused, or no
 * refresh token). A network failure while refreshing keeps the session.
 */
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    // Usage analytics (ADR-049) is best effort: its failures (401, 426, 429,
    // anything) never refresh or end a session, and never raise the update gate.
    if (String(error?.config?.url ?? '').startsWith('/usage/')) return Promise.reject(error)
    // Below the API's minimum build: the root layout swaps in the update screen.
    if (isUpdateRequired(error)) {
      useUpdateGate.getState().setRequired()
      return Promise.reject(error)
    }
    // A wrong password on a sign-in/claim call (even while signed in) is not an expired session.
    const config = error?.config as RetriableConfig | undefined
    const url = config?.url ?? ''
    const current = useAuthStore.getState().token
    if (
      !config ||
      error?.response?.status !== 401 ||
      url.startsWith('/auth/') ||
      !current ||
      config._retried
    ) {
      if (config?._retried && error?.response?.status === 401) {
        // Refreshed and still refused: the account can no longer do this.
        await useAuthStore.getState().signOut()
      }
      return Promise.reject(error)
    }

    let next: string | null
    try {
      // Another request may have refreshed while this one was in flight.
      next = bearer(config) !== current ? current : await refreshSession()
    } catch {
      return Promise.reject(error) // offline or throttled: keep the session
    }
    if (!next) {
      await useAuthStore.getState().signOut()
      return Promise.reject(error)
    }
    config._retried = true
    return api(config)
  },
)

/**
 * Sign out: end this device's session on the server (best effort, so it
 * works offline), then forget it locally.
 */
export async function logout() {
  if (useAuthStore.getState().token) {
    await api.post('/auth/logout', undefined, { timeout: 5_000 }).catch(() => undefined)
  }
  await useAuthStore.getState().signOut()
}

/** The exp claim (epoch seconds) of a JWT, or null when it can't be read. No signature check: the server is the authority. */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      Array.from(globalThis.atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')), (c) =>
        `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`,
      ).join(''),
    )
    const exp = (JSON.parse(json) as { exp?: unknown }).exp
    return typeof exp === 'number' ? exp : null
  } catch {
    return null
  }
}

/**
 * A stream request cannot be retried halfway, so the token must be fresh
 * before it opens (AI streaming, expo-workspace-integration.md section 5).
 * Returns the access token with more than `minSecondsLeft` left, refreshing
 * through the same single-flight refresher as the 401 interceptor. `null`
 * means signed out, or the session is over (then it signs out). A network
 * failure while refreshing keeps the session and returns the current token.
 */
export async function ensureFreshAccessToken(minSecondsLeft = 30): Promise<string | null> {
  const current = useAuthStore.getState().token
  if (!current) return null
  const exp = tokenExpiry(current)
  if (exp !== null && exp - Date.now() / 1000 > minSecondsLeft) return current
  if (exp === null && minSecondsLeft > 0 && !useAuthStore.getState().refreshToken) return current
  try {
    const next = await refreshSession()
    if (!next) {
      await useAuthStore.getState().signOut()
      return null
    }
    return next
  } catch {
    return current // offline or throttled: keep the session
  }
}

/** The API origin, for the one caller that cannot go through axios (the event stream). */
export const apiBaseUrl = (): string => String(api.defaults.baseURL ?? '')

/** Headers every API call carries; the stream client sends the same ones. */
export const commonApiHeaders = (): Record<string, string> => ({
  [APP_VERSION_HEADER]: versionHeader,
  [CLIENT_SUPPORTS_HEADER]: `${SUPPORTS_CATEGORIES},${SUPPORTS_REFRESH}`,
})
