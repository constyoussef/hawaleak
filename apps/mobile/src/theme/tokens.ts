/**
 * Hawaleak mobile theme ("Mada", ADR-048). Colour, space, radius, the type
 * scale and motion come from `@hawaleak/tokens`; this file adds the React
 * Native shape (font families, elevation, legacy aliases). No colour literals
 * other than elevation shadows and photo overlays (MEDIA) live here.
 * `@hawaleak/tokens` checks AA contrast; `__tests__/tokens.test.ts` re-checks
 * the derived theme.
 */
import {
  contrastRatio,
  madaColorKeys,
  madaPalettes,
  madaTypeScale,
  motion,
  radius as baseRadius,
  space as baseSpace,
  type ColorKey,
  type MadaPaletteTokens,
  type MadaTypeVariantName,
  type SchemeName,
} from '@hawaleak/tokens'

export type { SchemeName, ColorKey }
/** Kept under the old name: the mobile app only uses the Mada tints. */
export const colorKeys = madaColorKeys
export { contrastRatio, motion }

/** The opposite scheme's palette: ink-coloured surfaces (toasts) read against it. */
export const inversePalette = (scheme: SchemeName): MadaPaletteTokens =>
  madaPalettes[scheme === 'light' ? 'dark' : 'light']

/** Business categories that get a tile accent on home and search. */
export type CategoryKey =
  | 'PHARMACY'
  | 'RESTAURANT'
  | 'CLINIC'
  | 'CAFE'
  | 'BARBERSHOP'
  | 'GYM'
/** One accent per category: `fg` for the icon, `bg` a soft tint behind it. */
export type CategoryAccent = { fg: string; bg: string }

/** Category -> colorKey. Unknown categories fall back to the neutral accent. */
export const CATEGORY_COLOR: Record<CategoryKey, ColorKey> = {
  PHARMACY: 'teal',
  CLINIC: 'indigo',
  RESTAURANT: 'orange',
  CAFE: 'brown',
  BARBERSHOP: 'violet',
  GYM: 'olive',
}

export interface Palette extends MadaPaletteTokens {
  /** @deprecated alias of `separator`. */
  hairline: string
  /** Accent text/icons (active tab, links); alias of `brandText`. */
  accent: string
  /** @deprecated alias of `open`. */
  success: string
  /** @deprecated alias of `closingSoon`. */
  warning: string
  star: string
  /** Category tile accents (home, search). */
  category: Record<CategoryKey, CategoryAccent>
  /** Fallback accent for a category we don't know (ink2 on surface2). */
  categoryNeutral: CategoryAccent
}

/** Shadow props for a StyleSheet; spread together with an opaque backgroundColor (Android needs one). */
export interface ElevationStyle {
  shadowColor: string
  shadowOpacity: number
  shadowRadius: number
  shadowOffset: { width: number; height: number }
  elevation: number
}
export type ElevationLevel = 'card' | 'raised' | 'overlay'

export interface Theme {
  scheme: SchemeName
  colors: Palette
  elevation: Record<ElevationLevel, ElevationStyle>
}

export const radius = baseRadius

export const space = baseSpace

/** Font family names as registered by `useFonts` in the root layout. */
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

const rnNumeral = (v: 'numeral' | 'numeralLarge') => ({
  ...rn(v),
  fontVariant: ['tabular-nums' as const],
})

/**
 * Each weight is its own family: Android can't pick weights from one family
 * name. Don't add fontWeight. The legacy names (largeTitle, title1, title,
 * title2, callout) map to the closest Mada variant until screens move over.
 */
export const typeScale = {
  display: rn('display'),
  largeHeading: rn('largeHeading'),
  heading: rn('heading'),
  sectionHeading: rn('sectionHeading'),
  headline: rn('headline'),
  bodyLarge: rn('bodyLarge'),
  body: rn('body'),
  bodySmall: rn('bodySmall'),
  label: rn('label'),
  caption: rn('caption'),
  micro: rn('micro'),
  numeral: rnNumeral('numeral'),
  numeralLarge: rnNumeral('numeralLarge'),
  // Brand-only presets (not in the shared scale): the wordmark and the
  // category word on a typographic place cover.
  wordmark: { fontFamily: FONT.displayExtraBold, fontSize: 26, lineHeight: 32, writingDirection: 'rtl' as const },
  coverWord: { fontFamily: FONT.displayExtraBold, fontSize: 128, lineHeight: 150, writingDirection: 'rtl' as const },
  // Legacy aliases.
  largeTitle: rn('largeHeading'),
  title1: rn('heading'),
  title: rn('heading'),
  title2: rn('sectionHeading'),
  callout: rn('bodySmall'),
} as const
export type TypeVariant = keyof typeof typeScale

const buildPalette = (scheme: SchemeName, star: string): Palette => {
  const p = madaPalettes[scheme]
  const category = {} as Record<CategoryKey, CategoryAccent>
  for (const [cat, key] of Object.entries(CATEGORY_COLOR) as [CategoryKey, ColorKey][]) {
    category[cat] = madaColorKeys[key][scheme]
  }
  return {
    ...p,
    hairline: p.separator,
    accent: p.brandText,
    success: p.open,
    warning: p.closingSoon,
    star,
    category,
    categoryNeutral: { fg: p.ink2, bg: p.surface2 },
  }
}

export const LIGHT: Theme = {
  scheme: 'light',
  colors: buildPalette('light', '#D97706'),
  elevation: {
    card: {
      shadowColor: '#171725',
      shadowOpacity: 0.05,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    raised: {
      shadowColor: '#171725',
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    overlay: {
      shadowColor: '#171725',
      shadowOpacity: 0.18,
      shadowRadius: 28,
      shadowOffset: { width: 0, height: 12 },
      elevation: 12,
    },
  },
}

export const DARK: Theme = {
  scheme: 'dark',
  colors: buildPalette('dark', '#FFC107'),
  elevation: {
    card: {
      shadowColor: '#000000',
      shadowOpacity: 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    raised: {
      shadowColor: '#000000',
      shadowOpacity: 0.45,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    overlay: {
      shadowColor: '#000000',
      shadowOpacity: 0.55,
      shadowRadius: 28,
      shadowOffset: { width: 0, height: 12 },
      elevation: 12,
    },
  },
}

export const THEMES: Record<SchemeName, Theme> = { light: LIGHT, dark: DARK }

/**
 * Text and scrims over photos and video (reels, place screen, image cards).
 * Always dark in both schemes — the photo is the backdrop, not the theme.
 */
export const MEDIA = {
  ink: '#FFFFFF',
  ink2: 'rgba(255, 255, 255, 0.78)',
  ink3: '#D1D5DB',
  /** Even dim over a whole photo so white text reads anywhere on it. */
  dim: 'rgba(0, 0, 0, 0.42)',
  /** Lighter veil over full-screen video / hero photos. */
  veil: 'rgba(23, 23, 37, 0.4)',
  /** Small solid chip over a photo (type tags, icon circles). */
  chip: 'rgba(0, 0, 0, 0.55)',
  chipBorder: 'rgba(255, 255, 255, 0.2)',
  /** Caption panel along the bottom of an image card. */
  panel: 'rgba(23, 23, 37, 0.8)',
  /** Bottom-up fade for full-bleed media screens [top, bottom]. */
  scrim: ['rgba(23, 23, 37, 0)', 'rgba(23, 23, 37, 0.78)'] as const,
  textShadow: 'rgba(0, 0, 0, 0.75)',
  heart: '#FF5A5F',
  star: '#FFC107',
  live: '#22C55E',
}

/** Live crowd level colors, per scheme (badge dots and labels). */
export const crowdColor = (t: Theme, level: 'LOW' | 'MODERATE' | 'HIGH') =>
  level === 'LOW'
    ? t.colors.success
    : level === 'MODERATE'
      ? t.colors.warning
      : t.colors.danger
