import axios from 'axios'
import { useAuthStore } from '@/store/useAuthStore'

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

// Attach the signed-in token (staff or owner).
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// An expired or revoked token signs the user out instead of failing silently.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    // A wrong password on a sign-in/claim call (even while signed in) is not an expired session.
    const url: string = error?.config?.url ?? ''
    if (
      error?.response?.status === 401 &&
      !url.startsWith('/auth/') &&
      useAuthStore.getState().token
    ) {
      useAuthStore.getState().signOut()
    }
    return Promise.reject(error)
  },
)
