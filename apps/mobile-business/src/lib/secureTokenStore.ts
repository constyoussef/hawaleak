import * as SecureStore from 'expo-secure-store'
import type { StoredSession, TokenStore } from '@hawaleak/auth-core'

// Distinct from the consumer app's keys: the two apps never share a session.
export const ACCESS_KEY = 'hawaleak_business_access'
export const REFRESH_KEY = 'hawaleak_business_refresh'
export const META_KEY = 'hawaleak_business_meta'

/**
 * The session in the device keychain / keystore. The tokens get their own
 * entries (SecureStore values are size limited); the user and expiry share one.
 */
export const secureTokenStore: TokenStore = {
  async get() {
    const [accessToken, refreshToken, meta] = await Promise.all([
      SecureStore.getItemAsync(ACCESS_KEY),
      SecureStore.getItemAsync(REFRESH_KEY),
      SecureStore.getItemAsync(META_KEY),
    ])
    if (!accessToken || !meta) return null
    try {
      const { user, accessTokenExpiresAt } = JSON.parse(meta) as Pick<
        StoredSession,
        'user' | 'accessTokenExpiresAt'
      >
      if (!user) return null
      return {
        accessToken,
        user,
        ...(refreshToken ? { refreshToken } : {}),
        ...(accessTokenExpiresAt ? { accessTokenExpiresAt } : {}),
      }
    } catch {
      return null
    }
  },
  async set({ accessToken, refreshToken, user, accessTokenExpiresAt }) {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, accessToken),
      SecureStore.setItemAsync(
        META_KEY,
        JSON.stringify({ user, accessTokenExpiresAt }),
      ),
      refreshToken
        ? SecureStore.setItemAsync(REFRESH_KEY, refreshToken)
        : SecureStore.deleteItemAsync(REFRESH_KEY),
    ])
  },
  async clear() {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_KEY),
      SecureStore.deleteItemAsync(REFRESH_KEY),
      SecureStore.deleteItemAsync(META_KEY),
    ])
  },
}
