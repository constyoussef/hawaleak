/**
 * Where a signed-in session lives on the device. Apps supply the adapter
 * (expo-secure-store, localStorage, ...); this package has none.
 * Seeded from apps/mobile/src/store/useAuthStore.ts (the mobile app keeps its
 * own copy until after the beta, per the P4.0 plan).
 */
import type { AuthResponse } from '@hawaleak/types'

/** What POST /auth/* issues: token pair, user, and expiry. */
export type StoredSession = AuthResponse['data']

export interface TokenStore {
  get(): Promise<StoredSession | null>
  set(session: StoredSession): Promise<void>
  clear(): Promise<void>
}
