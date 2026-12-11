/**
 * Single-flight session refresher. Seeded from apps/mobile/src/lib/refresh.ts
 * (the mobile app keeps its own copy until after the beta, per the P4.0 plan).
 */
import type { AuthResponse } from '@hawaleak/types'

type Issued = AuthResponse['data']

export interface RefresherDeps {
  /** The stored refresh token, or null for sessions without one (old sign-ins). */
  getRefreshToken: () => string | null
  /** POST /auth/refresh. */
  post: (refreshToken: string) => Promise<Issued>
  /** Store the new pair. */
  save: (issued: Issued) => Promise<void>
}

/** HTTP statuses from /auth/refresh that mean the session is over. */
const SESSION_OVER = new Set([400, 401, 403])

/**
 * Refreshes the session, one request at a time (P1.2): every 401 that
 * arrives while a refresh is running waits for that same refresh. Two
 * parallel refreshes would present one token twice, which the API treats
 * as theft after its grace period.
 *
 * Resolves to the new access token, or `null` when the session is over
 * (no refresh token, or the API refused it). Rejects on network errors,
 * rate limits and the like, so the caller keeps the session.
 */
export function createRefresher(deps: RefresherDeps) {
  let inFlight: Promise<string | null> | null = null

  const run = async (): Promise<string | null> => {
    const token = deps.getRefreshToken()
    if (!token) return null
    try {
      const issued = await deps.post(token)
      await deps.save(issued)
      return issued.accessToken
    } catch (err) {
      const status = (err as { response?: { status?: number } } | null)
        ?.response?.status
      if (status !== undefined && SESSION_OVER.has(status)) return null
      throw err
    }
  }

  return () => {
    inFlight ??= run().finally(() => {
      inFlight = null
    })
    return inFlight
  }
}
