/**
 * The one axios client factory: app-version + bearer headers, one refresh and
 * retry on 401, and the 426 update gate. Seeded from
 * apps/mobile/src/lib/api.ts (the mobile app keeps its own copy until after
 * the beta, per the P4.0 plan). Storage and UI stay with the app: it passes
 * callbacks in, nothing here touches a store, React or Expo.
 */
import axios, {
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios'
import { APP_VERSION_HEADER, isUpdateRequired } from './appVersion'

export interface ApiClientOptions {
  baseURL: string
  /** Full header value, e.g. appVersionHeader(native, JS_BUILD). */
  appVersion: string
  /** The current access token, or null when signed out. */
  getAccessToken: () => string | null | Promise<string | null>
  /**
   * Refresh the session (createRefresher from @hawaleak/auth-core; it shares
   * one in-flight refresh). Resolves the new access token, or null when the
   * session is over. Rejects on network errors, which keep the session.
   */
  refresh: () => Promise<string | null>
  /** The session is really over: refresh refused, or still 401 after a refresh. */
  onSessionOver: () => void | Promise<void>
  /** The API answered 426 UPDATE_REQUIRED. */
  onUpdateRequired: () => void
  /** Default 15 s. */
  timeoutMs?: number
  /**
   * Request URLs starting with any of these never refresh or end a session.
   * Default ['/auth/'] (sign-in, claim and the refresh call itself: a wrong
   * password is not an expired session). Add best-effort paths such as
   * '/usage/' when the app has them.
   */
  noRefreshPrefixes?: string[]
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean }

const bearer = (config: RetriableConfig) =>
  String(config.headers?.Authorization ?? '').replace(/^Bearer /, '')

export function createApiClient(options: ApiClientOptions): AxiosInstance {
  const {
    baseURL,
    appVersion,
    getAccessToken,
    refresh,
    onSessionOver,
    onUpdateRequired,
    timeoutMs = 15_000,
    noRefreshPrefixes = ['/auth/'],
  } = options

  const api = axios.create({ baseURL, timeout: timeoutMs })

  // Attach the app version (M1.1 gate) and the signed-in token.
  api.interceptors.request.use(async (config) => {
    config.headers[APP_VERSION_HEADER] = appVersion
    // A retry already carries the refreshed token (set below); keep it.
    if ((config as RetriableConfig)._retried) return config
    const token = await getAccessToken()
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  })

  /**
   * A 401 refreshes the session once and retries the request; the session is
   * ended only when it is really over (refresh refused, or no refresh token).
   * A network failure while refreshing keeps the session.
   */
  api.interceptors.response.use(
    (res) => res,
    async (error) => {
      // Below the API's minimum build: the app swaps in its update screen.
      if (isUpdateRequired(error)) {
        onUpdateRequired()
        return Promise.reject(error)
      }
      const config = error?.config as RetriableConfig | undefined
      const url = config?.url ?? ''
      const current = await getAccessToken()
      if (
        !config ||
        error?.response?.status !== 401 ||
        noRefreshPrefixes.some((prefix) => url.startsWith(prefix)) ||
        !current ||
        config._retried
      ) {
        if (config?._retried && error?.response?.status === 401) {
          // Refreshed and still refused: the account can no longer do this.
          await onSessionOver()
        }
        return Promise.reject(error)
      }

      let next: string | null
      try {
        // Another request may have refreshed while this one was in flight.
        next = bearer(config) !== current ? current : await refresh()
      } catch {
        return Promise.reject(error) // offline or throttled: keep the session
      }
      if (!next) {
        await onSessionOver()
        return Promise.reject(error)
      }
      config._retried = true
      config.headers.Authorization = `Bearer ${next}`
      return api(config)
    },
  )

  return api
}
