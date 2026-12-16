import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { AccessibilityInfo, useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import {
  deliveryPalettes,
  madaTypeScale,
  radius,
  space,
  type DeliveryPaletteTokens,
  type MadaTypeStyle,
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

const PREF_KEY = 'hawaleak_delivery_theme_v1'

/** Night is the hero scheme; the rider's choice is kept on the device. */
export const useThemePreference = create<ThemePrefStore>((set) => ({
  preference: 'dark',
  setPreference: (preference) => {
    set({ preference })
    AsyncStorage.setItem(PREF_KEY, preference).catch(() => undefined)
  },
}))

async function restorePreference(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(PREF_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      useThemePreference.setState({ preference: saved })
    }
  } catch {
    // Unreadable storage: keep Night.
  }
}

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

/** Delivery-only sizes for money and distance (the biggest numbers on screen). */
const deliveryExtras = {
  hero: { fontSize: 64, lineHeight: 72, weight: 800, family: 'display' },
  figure: { fontSize: 34, lineHeight: 42, weight: 800, family: 'display' },
  button: { fontSize: 20, lineHeight: 28, weight: 700, family: 'text' },
  stop: { fontSize: 21, lineHeight: 30, weight: 700, family: 'text' },
} as const satisfies Record<string, MadaTypeStyle>

const deliveryTypeScale: Record<MadaTypeVariantName | keyof typeof deliveryExtras, MadaTypeStyle> = {
  ...madaTypeScale,
  ...deliveryExtras,
}

export type TypeVariant = keyof typeof deliveryTypeScale

/** React Native text style for a variant (each weight is its own family). */
export function typeStyle(variant: TypeVariant) {
  const s = deliveryTypeScale[variant]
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
  colors: DeliveryPaletteTokens
}

const ThemeContext = createContext<Theme | null>(null)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme()
  const preference = useThemePreference((s) => s.preference)
  useEffect(() => {
    void restorePreference()
  }, [])
  const scheme: SchemeName =
    preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference
  const value = useMemo(() => ({ scheme, colors: deliveryPalettes[scheme] }), [scheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>')
  return theme
}

/** True when the system asks for less motion; animations then jump to their end state. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setReduce(v))
      .catch(() => undefined)
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce)
    return () => {
      alive = false
      sub?.remove()
    }
  }, [])
  return reduce
}

const channel = (hex: string, shift: number) => parseInt(hex.slice(1 + shift, 3 + shift), 16)

/** `from` blended towards `to` (0..1), for the route line's teal-to-lime run. */
export function blendHex(from: string, to: string, t: number): string {
  const mix = (shift: number) =>
    Math.round(channel(from, shift) + (channel(to, shift) - channel(from, shift)) * t)
      .toString(16)
      .padStart(2, '0')
  return `#${mix(0)}${mix(2)}${mix(4)}`
}
