/**
 * Theme for the Business app: its own palette grown from its logo (ADR-057).
 * Colour, space, radius and the type scale come from `@hawaleak/tokens`; this file adds the React Native
 * shape (font families). Own copy on purpose: ADR-047 shares no screens or
 * components between apps.
 */
import {
  businessPalettes,
  madaTypeScale,
  radius,
  space,
  type BusinessPaletteTokens,
  type MadaTypeVariantName,
  type SchemeName,
} from '@hawaleak/tokens'

export type { SchemeName }
export { radius, space }

export const FONT = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold',
  displayMedium: 'Alexandria_500Medium',
  displayBold: 'Alexandria_700Bold',
  displayExtraBold: 'Alexandria_800ExtraBold',
} as const

const TEXT_FAMILY = {
  400: FONT.regular,
  500: FONT.medium,
  600: FONT.semibold,
  700: FONT.bold,
} as const

const DISPLAY_FAMILY = {
  500: FONT.displayMedium,
  700: FONT.displayBold,
  800: FONT.displayExtraBold,
} as const

const fontFamilyFor = (s: (typeof madaTypeScale)[MadaTypeVariantName]): string => {
  if (s.family === 'display') {
    return s.weight === 500 || s.weight === 700 || s.weight === 800
      ? DISPLAY_FAMILY[s.weight]
      : FONT.displayBold
  }
  return s.weight === 800 ? FONT.bold : TEXT_FAMILY[s.weight]
}

const rn = (v: MadaTypeVariantName) => ({
  fontFamily: fontFamilyFor(madaTypeScale[v]),
  fontSize: madaTypeScale[v].fontSize,
  lineHeight: madaTypeScale[v].lineHeight,
  writingDirection: 'rtl' as const,
})

/** Each weight is its own family (Android); never add fontWeight. */
export const typeScale = {
  display: rn('display'),
  largeHeading: rn('largeHeading'),
  heading: rn('heading'),
  sectionHeading: rn('sectionHeading'),
  headline: rn('headline'),
  body: rn('body'),
  bodySmall: rn('bodySmall'),
  label: rn('label'),
  caption: rn('caption'),
  micro: rn('micro'),
  /** The one big fact of a screen: Alexandria 800. */
  hero: {
    fontFamily: FONT.displayExtraBold,
    fontSize: 44,
    lineHeight: 60,
    writingDirection: 'rtl' as const,
  },
  /** Screen titles and the open/closed word: Alexandria 800, 34. */
  title: {
    fontFamily: FONT.displayExtraBold,
    fontSize: 34,
    lineHeight: 50,
    writingDirection: 'rtl' as const,
  },
  /** The open/closed word. Alexandria draws the final ي of «دلوقتي» without dots, so this one is IBM Plex Sans Arabic Bold. */
  statusWord: {
    fontFamily: FONT.bold,
    fontSize: 38,
    lineHeight: 56,
    writingDirection: 'rtl' as const,
  },
  /** The sign: Alexandria 800; the sign sizes it by name length. */
  sign: {
    fontFamily: FONT.displayExtraBold,
    fontSize: 34,
    lineHeight: 48,
    writingDirection: 'rtl' as const,
  },
  numeral: { ...rn('numeral'), fontVariant: ['tabular-nums'] as ['tabular-nums'] },
  numeralLarge: { ...rn('numeralLarge'), fontVariant: ['tabular-nums'] as ['tabular-nums'] },
} as const
export type TypeVariant = keyof typeof typeScale

export interface Theme {
  scheme: SchemeName
  colors: BusinessPaletteTokens
}

export const THEMES: Record<SchemeName, Theme> = {
  light: { scheme: 'light', colors: businessPalettes.light },
  dark: { scheme: 'dark', colors: businessPalettes.dark },
}
