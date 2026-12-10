import * as SecureStore from 'expo-secure-store'
import { create } from 'zustand'
import { UserRole, type AuthUser } from '@hawaleak/types'

export type { AuthUser }

const TOKEN_KEY = 'hawaleak.auth.token'
const USER_KEY = 'hawaleak.auth.user'
const REFRESH_KEY = 'hawaleak.auth.refresh'

interface AuthState {
  user: AuthUser | null
  token: string | null
  /** Rotating refresh token (P1.2); null for sessions signed in before JS build 4. */
  refreshToken: string | null
  /** False until the stored session has been read on launch. */
  hydrated: boolean
  hydrate: () => Promise<void>
  /** Store a sign-in or refresh result; a missing refresh token clears the stored one. */
  setSession: (
    token: string,
    user: AuthUser,
    refreshToken?: string | null,
  ) => Promise<void>
  signOut: () => Promise<void>
}

/**
 * Signed-in session. The token lives only in the OS secure store (iOS
 * Keychain / Android Keystore) and in memory — never in AsyncStorage
 * (docs/ai/security-policy.md).
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  refreshToken: null,
  hydrated: false,
  hydrate: async () => {
    try {
      const [token, user, refreshToken] = await Promise.all([
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(USER_KEY),
        SecureStore.getItemAsync(REFRESH_KEY),
      ])
      // Sessions stored before owner mode have no `phone`.
      const parsed =
        token && user ? (JSON.parse(user) as Partial<AuthUser>) : null
      set({
        token,
        refreshToken: token ? refreshToken : null,
        user: parsed
          ? ({
              ...parsed,
              email: parsed.email ?? null,
              phone: parsed.phone ?? null,
            } as AuthUser)
          : null,
        hydrated: true,
      })
    } catch {
      set({ token: null, refreshToken: null, user: null, hydrated: true })
    }
  },
  setSession: async (token, user, refreshToken = null) => {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, token),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
      refreshToken
        ? SecureStore.setItemAsync(REFRESH_KEY, refreshToken)
        : SecureStore.deleteItemAsync(REFRESH_KEY),
    ])
    set({ token, user, refreshToken })
  },
  signOut: async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(REFRESH_KEY),
    ])
    set({ token: null, refreshToken: null, user: null })
  },
}))

export const isStaff = (user: AuthUser | null) =>
  !!user && (user.role === UserRole.ADMIN || user.role === UserRole.DATA_ENTRY)

export const isOwner = (user: AuthUser | null) =>
  !!user && user.role === UserRole.PLACE_OWNER

/**
 * An owner-mode account that has not been approved yet: a plain USER who
 * signed up in the app to claim a place or add a business (P2.8). It can only
 * file claims and drafts; approval turns it into a PLACE_OWNER server-side.
 */
export const isClaimant = (user: AuthUser | null) =>
  !!user && user.role === UserRole.USER

/** Anyone who may use the claim and draft flows. */
export const canClaim = (user: AuthUser | null) => isOwner(user) || isClaimant(user)
