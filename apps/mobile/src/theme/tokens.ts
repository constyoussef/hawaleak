/**
 * Hawaleak mobile theme. Colour, space, radius and the type scale come from
 * `@hawaleak/tokens` ("Quiet Heritage"); this file adds the React Native
 * shape (font families, elevation, legacy aliases). No colour literals other
 * than elevation shadows and photo overlays (MEDIA) live here.
 * `@hawaleak/tokens` checks AA contrast; `__tests__/tokens.test.ts` re-checks
 * the derived theme.
 */
import {
  colorKeys,
  contrastRatio,
  palettes,
  radius as baseRadius,
  space as baseSpace,
  typeScale as baseTypeScale,
  type ColorKey,
  type PaletteTokens,
  type SchemeName,
} from '@hawaleak/tokens'

export type { SchemeName, ColorKey }
export { colorKeys, contrastRatio }

/** The opposite scheme's palette: ink-coloured surfaces (toasts) read against it. */
export const inversePalette = (scheme: SchemeName): PaletteTokens =>
  palettes[scheme === 'light' ? 'dark' : 'light']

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

export interface Palette extends PaletteTokens {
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

/** IBM Plex Sans Arabic family names as registered by `useFonts` in the root layout. */
export const FONT = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold',
} as const

const FAMILY_BY_WEIGHT = {
  400: FONT.regular,
  500: FONT.medium,
  600: FONT.semibold,
  700: FONT.bold,
} as const

const rn = (v: keyof typeof baseTypeScale) => ({
  fontFamily: FAMILY_BY_WEIGHT[baseTypeScale[v].weight],
  fontSize: baseTypeScale[v].fontSize,
  lineHeight: baseTypeScale[v].lineHeight,
  writingDirection: 'rtl' as const,
})

/**
 * Each weight is its own family: Android can't pick weights from one family
 * name. Don't add fontWeight. `display` and `title` are the old names of
 * `largeTitle` and `title1`.
 */
export const typeScale = {
  largeTitle: rn('largeTitle'),
  title1: rn('title1'),
  title2: rn('title2'),
  headline: rn('headline'),
  body: rn('body'),
  callout: rn('callout'),
  label: rn('label'),
  caption: rn('caption'),
  micro: rn('micro'),
  display: rn('largeTitle'),
  title: rn('title1'),
} as const
export type TypeVariant = keyof typeof typeScale

const buildPalette = (scheme: SchemeName, star: string): Palette => {
  const p = palettes[scheme]
  const category = {} as Record<CategoryKey, CategoryAccent>
  for (const [cat, key] of Object.entries(CATEGORY_COLOR) as [CategoryKey, ColorKey][]) {
    category[cat] = colorKeys[key][scheme]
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
      shadowColor: '#1C1917',
      shadowOpacity: 0.06,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    raised: {
      shadowColor: '#1C1917',
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    overlay: {
      shadowColor: '#1C1917',
      shadowOpacity: 0.16,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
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
      shadowOpacity: 0.3,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    raised: {
      shadowColor: '#000000',
      shadowOpacity: 0.4,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    overlay: {
      shadowColor: '#000000',
      shadowOpacity: 0.5,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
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
  veil: 'rgba(15, 14, 13, 0.4)',
  /** Small solid chip over a photo (type tags, icon circles). */
  chip: 'rgba(0, 0, 0, 0.55)',
  chipBorder: 'rgba(255, 255, 255, 0.2)',
  /** Caption panel along the bottom of an image card. */
  panel: 'rgba(15, 14, 13, 0.8)',
  /** Bottom-up fade for full-bleed media screens [top, bottom]. */
  scrim: ['rgba(15, 14, 13, 0)', 'rgba(15, 14, 13, 0.78)'] as const,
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
