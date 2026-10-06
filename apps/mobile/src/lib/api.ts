import axios from 'axios'

/**
 * The one HTTP client (architecture.md: never call fetch directly).
 * Local dev: the iOS simulator reaches the host at localhost; the Android
 * emulator needs http://10.0.2.2:3000 (or `adb reverse tcp:3000 tcp:3000`).
 */
export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000',
  timeout: 10_000,
})

// Hook-in point for the JWT interceptor once mobile auth exists:
// api.interceptors.request.use((config) => { ...attach token...; return config })
