import { createContext, useContext, useMemo } from 'react'
import { useColorScheme } from 'react-native'
import { create } from 'zustand'
import {
  madaPalettes,
  madaTypeScale,
  radius,
  space,
  type MadaPaletteTokens,
  type MadaTypeVariantName,
  type SchemeName,
} from '@hawaleak/tokens'

export { radius, space }
export type { SchemeName }

export type ThemePreference = 'light' | 'dark' | 'system'

interface ThemePrefStore {
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
}

export const useThemePreference = create<ThemePrefStore>((set) => ({
  preference: 'system',
  setPreference: (preference) => set({ preference }),
}))

/** Font family names as registered by `useFonts` in the root layout. */
const TEXT_FONT = {
  400: 'IBMPlexSansArabic_400Regular',
  500: 'IBMPlexSansArabic_500Medium',
  600: 'IBMPlexSansArabic_600SemiBold',
  700: 'IBMPlexSansArabic_700Bold',
  800: 'IBMPlexSansArabic_700Bold',
} as const

const DISPLAY_FONT = {
  400: 'Alexandria_500Medium',
  500: 'Alexandria_500Medium',
  600: 'Alexandria_700Bold',
  700: 'Alexandria_700Bold',
  800: 'Alexandria_800ExtraBold',
} as const

export type TypeVariant = MadaTypeVariantName

/** React Native text style for a Mada variant (each weight is its own family). */
export function typeStyle(variant: TypeVariant) {
  const s = madaTypeScale[variant]
  const fontFamily = s.family === 'display' ? DISPLAY_FONT[s.weight] : TEXT_FONT[s.weight]
  return {
    fontFamily,
    fontSize: s.fontSize,
    lineHeight: s.lineHeight,
    writingDirection: 'rtl' as const,
  }
}

export interface Theme {
  scheme: SchemeName
  colors: MadaPaletteTokens
}

const ThemeContext = createContext<Theme | null>(null)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme()
  const preference = useThemePreference((s) => s.preference)
  const scheme: SchemeName =
    preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference
  const value = useMemo(() => ({ scheme, colors: madaPalettes[scheme] }), [scheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>')
  return theme
}
