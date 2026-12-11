import { createContext, useContext, useMemo } from 'react'
import { useColorScheme } from 'react-native'
import { useThemeStore } from '@/store/useThemeStore'
import { THEMES, type Theme } from './tokens'

const ThemeContext = createContext<Theme | null>(null)

/** Theme from the user's preference (light / dark / system). */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme()
  const preference = useThemeStore((s) => s.preference)
  const scheme = preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference
  const value = useMemo(() => THEMES[scheme], [scheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>')
  return theme
}
