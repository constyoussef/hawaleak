import axios from 'axios'
import Constants from 'expo-constants'
import {
  CLIENT_APP_HEADER,
  CLIENT_SUPPORTS_HEADER,
  SUPPORTS_REFRESH,
  type AuthResponse,
  type RefreshInput,
} from '@hawaleak/types'
import { appVersionHeader, createApiClient } from '@hawaleak/api-client'
import { createRefresher, createSession } from '@hawaleak/auth-core'
import { JS_BUILD } from '@/lib/appVersion'
import { secureTokenStore } from '@/lib/secureTokenStore'
import { useSessionStore } from '@/store/useSessionStore'

/** The API sees this app as `delivery` (ADR-047). */
export const CLIENT_APP = 'delivery'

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
  // Rider sign-in and the password change are never "an expired session".
  noRefreshPrefixes: ['/auth/', '/rider/auth/'],
})
api.defaults.headers.common[CLIENT_APP_HEADER] = CLIENT_APP
// Short access token plus a rotating refresh token, as the consumer app asks.
api.defaults.headers.common[CLIENT_SUPPORTS_HEADER] = SUPPORTS_REFRESH

export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED'

// Any 403 PASSWORD_CHANGE_REQUIRED routes to the change-password screen.
api.interceptors.response.use(undefined, (error) => {
  if (
    axios.isAxiosError(error) &&
    error.response?.status === 403 &&
    (error.response.data as { code?: string } | undefined)?.code ===
      PASSWORD_CHANGE_REQUIRED
  ) {
    useSessionStore.setState({ mustChangePassword: true })
  }
  return Promise.reject(error)
})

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

/** HTTP status of a failed request, `'network'` when there was no answer, else null. */
export function httpStatus(error: unknown): number | 'network' | null {
  if (!axios.isAxiosError(error)) return null
  return error.response ? error.response.status : 'network'
}
