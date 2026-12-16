import * as SecureStore from 'expo-secure-store'
import { create } from 'zustand'

export type ThemePreference = 'system' | 'light' | 'dark'

/** The chosen appearance, kept on the device between launches. */
export const THEME_KEY = 'hawaleak_business_theme'
const VALUES: readonly ThemePreference[] = ['system', 'light', 'dark']

interface ThemeState {
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
  /** Read the saved choice (launch). Never throws. */
  hydrate: () => Promise<void>
}

export const useThemeStore = create<ThemeState>((set) => ({
  // Night is the hero scheme of the shop front; Day stays one tap away in the account tab.
  preference: 'dark',
  setPreference: (preference) => {
    set({ preference })
    SecureStore.setItemAsync(THEME_KEY, preference).catch(() => undefined)
  },
  hydrate: async () => {
    try {
      const saved = await SecureStore.getItemAsync(THEME_KEY)
      const match = VALUES.find((v) => v === saved)
      if (match) set({ preference: match })
    } catch {
      // Unreadable storage: keep the default.
    }
  },
}))
