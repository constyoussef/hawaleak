import { create } from 'zustand'

export type ThemePreference = 'system' | 'light' | 'dark'

interface ThemeState {
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
}

export const useThemeStore = create<ThemeState>((set) => ({
  // Night is the hero scheme of the shop front; Day stays one tap away in the account tab.
  preference: 'dark',
  setPreference: (preference) => set({ preference }),
}))
