import { createContext, useContext, useMemo } from 'react'
import { useColorScheme } from 'react-native'
import { useThemeStore } from '@/store/useThemeStore'
import { THEMES, type SchemeName, type Theme } from './tokens'

const ThemeContext = createContext<Theme | null>(null)

/**
 * App theme from the user's preference (or the device). `scheme` forces one
 * for a subtree, e.g. reels, which are always dark media. `theme` replaces
 * the whole theme for a subtree (Ember, the restaurants experience) and wins
 * over both.
 */
export function ThemeProvider({
  children,
  scheme: forced,
  theme: override,
}: {
  children: React.ReactNode
  scheme?: SchemeName
  theme?: Theme
}) {
  const system = useColorScheme()
  const preference = useThemeStore((s) => s.preference)

  const scheme =
    forced ??
    (preference === 'system'
      ? system === 'light'
        ? 'light'
        : 'dark'
      : preference)
  const value = useMemo(() => override ?? THEMES[scheme], [override, scheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>')
  return theme
}
