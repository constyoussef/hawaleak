import axios from 'axios'
import { useAuthStore } from '@/store/useAuthStore'

/**
 * The one HTTP client (architecture.md: never call fetch directly).
 * Local dev: the iOS simulator reaches the host at localhost; the Android
 * emulator needs http://10.0.2.2:3000 (or `adb reverse tcp:3000 tcp:3000`).
 */
export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000',
  timeout: 15_000,
})

// Attach the signed-in token (staff today; owners later).
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// An expired or revoked token signs the user out instead of failing silently.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error?.response?.status === 401 && useAuthStore.getState().token) {
      useAuthStore.getState().signOut()
    }
    return Promise.reject(error)
  },
)
