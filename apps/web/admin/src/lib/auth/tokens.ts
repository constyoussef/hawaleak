import {
  CLIENT_APP_HEADER,
  CLIENT_SUPPORTS_HEADER,
  SUPPORTS_REFRESH,
  type AuthResponse,
  type RefreshInput,
} from '@hawaleak/types'

/**
 * Admin sign-ins are admin-audience (ADR-045) and use refresh tokens
 * (P1.2): a 15-minute API token, refreshed in the NextAuth `jwt` callback.
 */
export const SIGN_IN_HEADERS = {
  'Content-Type': 'application/json',
  [CLIENT_SUPPORTS_HEADER]: SUPPORTS_REFRESH,
  [CLIENT_APP_HEADER]: 'admin',
} as const

/** Refresh this long before the access token expires. */
export const REFRESH_AHEAD_MS = 60_000

export type ApiTokens = {
  accessToken: string
  refreshToken?: string
  /** Epoch ms; absent for long tokens (sessions from before P1.2). */
  accessTokenExpiresAt?: number
}

export function tokensFrom(data: AuthResponse['data']): ApiTokens {
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    accessTokenExpiresAt: data.accessTokenExpiresAt
      ? Date.parse(data.accessTokenExpiresAt)
      : undefined,
  }
}

/** True when the stored access token should be refreshed now. */
export function needsRefresh(tokens: ApiTokens, now = Date.now()): boolean {
  return (
    !!tokens.refreshToken &&
    tokens.accessTokenExpiresAt !== undefined &&
    now >= tokens.accessTokenExpiresAt - REFRESH_AHEAD_MS
  )
}

/**
 * POST /auth/refresh. `"over"`: the API refused the token, so the session
 * has ended; `"unreachable"`: try again on the next request.
 */
export async function refreshTokens(
  refreshToken: string,
): Promise<ApiTokens | 'over' | 'unreachable'> {
  const res = await fetch(`${process.env.API_URL}/auth/refresh`, {
    method: 'POST',
    headers: SIGN_IN_HEADERS,
    body: JSON.stringify({ refreshToken } satisfies RefreshInput),
    cache: 'no-store',
  }).catch(() => null)
  if (!res) return 'unreachable'
  if (res.status === 400 || res.status === 401 || res.status === 403)
    return 'over'
  if (!res.ok) return 'unreachable'
  const { data } = (await res.json()) as AuthResponse
  return tokensFrom(data)
}

/** POST /auth/logout: end the API session behind this admin sign-in (best effort). */
export async function revokeSession(accessToken: string): Promise<void> {
  await fetch(`${process.env.API_URL}/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  }).catch(() => undefined)
}
