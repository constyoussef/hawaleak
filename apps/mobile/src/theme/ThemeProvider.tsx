import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { AccessibilityInfo, useColorScheme } from 'react-native'
import { useThemeStore } from '@/store/useThemeStore'
import { THEMES, type Theme } from './tokens'

interface ThemeContextValue extends Theme {
  /** True when the user turned on iOS "Reduce Transparency": glass goes opaque. */
  reduceTransparency: boolean
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme()
  const preference = useThemeStore((s) => s.preference)
  const [reduceTransparency, setReduceTransparency] = useState(false)

  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then(setReduceTransparency)
      .catch(() => {})
    const sub = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      setReduceTransparency,
    )
    return () => sub.remove()
  }, [])

  const scheme =
    preference === 'system'
      ? system === 'light'
        ? 'light'
        : 'dark'
      : preference
  const value = useMemo(
    () => ({ ...THEMES[scheme], reduceTransparency }),
    [scheme, reduceTransparency],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>')
  return theme
}
