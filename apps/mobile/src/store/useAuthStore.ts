import * as SecureStore from 'expo-secure-store'
import { create } from 'zustand'
import { UserRole, type User } from '@hawaleak/types'

export type AuthUser = Pick<User, 'id' | 'email' | 'role'>

const TOKEN_KEY = 'hawaleak.auth.token'
const USER_KEY = 'hawaleak.auth.user'

interface AuthState {
  user: AuthUser | null
  token: string | null
  /** False until the stored session has been read on launch. */
  hydrated: boolean
  hydrate: () => Promise<void>
  setSession: (token: string, user: AuthUser) => Promise<void>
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
  hydrated: false,
  hydrate: async () => {
    try {
      const [token, user] = await Promise.all([
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(USER_KEY),
      ])
      set({ token, user: token && user ? (JSON.parse(user) as AuthUser) : null, hydrated: true })
    } catch {
      set({ token: null, user: null, hydrated: true })
    }
  },
  setSession: async (token, user) => {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, token),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
    ])
    set({ token, user })
  },
  signOut: async () => {
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)])
    set({ token: null, user: null })
  },
}))

export const isStaff = (user: AuthUser | null) =>
  !!user && (user.role === UserRole.ADMIN || user.role === UserRole.DATA_ENTRY)
