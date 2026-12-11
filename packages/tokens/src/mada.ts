/**
 * "Mada" (المدى): the mobile app's palette, type scale and motion tokens
 * (ADR-048, docs/redesign/02-design-system.md). Lives next to the Quiet
 * Heritage exports, which the web apps still use unchanged.
 */
import type {
  ColorKey,
  ColorKeyTone,
  PaletteTokens,
  SchemeName,
} from './palette'

export interface MadaPaletteTokens extends PaletteTokens {
  /** Peach: "you" dot, time band, highlights. Fill only; never carries text by itself. */
  warm: string
  /** Large warm areas (context card). */
  warmSoft: string
  /** Text on `warm`. */
  onWarm: string
  /** Decorative tint only; never text, never status. */
  sage: string
}

const light: MadaPaletteTokens = {
  canvas: '#F5F2EB',
  surface: '#FFFDF8',
  surface2: '#EDE9E0',
  surface3: '#E3DED3',
  separator: '#D9D5CC',
  ink: '#171725',
  ink2: '#4E4B5E',
  ink3: '#6A667C',
  brand: '#5555E8',
  brandText: '#4646D6',
  brandPressed: '#4444CC',
  onBrand: '#FFFFFF',
  brandSoft: '#E6E5F8',
  open: '#13753A',
  openSoft: '#E4EFE3',
  closingSoon: '#A84D08',
  closingSoonSoft: '#F8EAD9',
  closed: '#6A667C',
  danger: '#B42318',
  dangerSoft: '#F8E4E0',
  info: '#3F5560',
  infoSoft: '#E3E9EC',
  warm: '#F4A77A',
  warmSoft: '#F9DCC8',
  onWarm: '#171725',
  sage: '#A6B49B',
}

const dark: MadaPaletteTokens = {
  canvas: '#171725',
  surface: '#1F1F31',
  surface2: '#28283D',
  surface3: '#323249',
  separator: '#34344C',
  ink: '#F5F2EB',
  ink2: '#A9A6BC',
  ink3: '#9592A9',
  brand: '#5B5BEB',
  brandText: '#9B9BFF',
  brandPressed: '#4B4BD6',
  onBrand: '#FFFFFF',
  brandSoft: '#2A2A55',
  open: '#4ADE80',
  openSoft: '#183324',
  closingSoon: '#FBBF24',
  closingSoonSoft: '#3A2E14',
  closed: '#9592A9',
  danger: '#F87171',
  dangerSoft: '#3D1E25',
  info: '#9FB6C2',
  infoSoft: '#1E2A33',
  warm: '#F4A77A',
  warmSoft: '#4A3226',
  onWarm: '#171725',
  sage: '#7E8C74',
}

export const madaPalettes: Record<SchemeName, MadaPaletteTokens> = {
  light,
  dark,
}

/** `fg` as a soft tint: 12% alpha in light, 16% in dark. */
const tone = (fg: string, scheme: SchemeName): ColorKeyTone => {
  const n = parseInt(fg.slice(1), 16)
  const alpha = scheme === 'light' ? 0.12 : 0.16
  return {
    fg,
    bg: `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`,
  }
}

const pair = (l: string, d: string): Record<SchemeName, ColorKeyTone> => ({
  light: tone(l, 'light'),
  dark: tone(d, 'dark'),
})

/**
 * Category tints. The key names are stable data ids (each category row stores
 * one), so they never change; the hues are re-tuned for Mada. `indigo`
 * renders as berry on purpose: an indigo clinic would read as the brand.
 */
export const madaColorKeys: Record<
  ColorKey,
  Record<SchemeName, ColorKeyTone>
> = {
  teal: pair('#0F766E', '#2DD4BF'),
  indigo: pair('#A83E6B', '#E68AB0'),
  orange: pair('#B5452A', '#F28A6E'),
  brown: pair('#8B5E3C', '#C8A07E'),
  violet: pair('#7A3E9D', '#C79BE0'),
  olive: pair('#5E7A2E', '#B5CF7A'),
  blue: pair('#2F5D8A', '#8DB4DC'),
  cyan: pair('#0E7490', '#67E8F9'),
}

export type MadaTypeVariantName =
  | 'display'
  | 'largeHeading'
  | 'heading'
  | 'sectionHeading'
  | 'headline'
  | 'bodyLarge'
  | 'body'
  | 'bodySmall'
  | 'label'
  | 'caption'
  | 'micro'
  | 'numeral'
  | 'numeralLarge'

export interface MadaTypeStyle {
  fontSize: number
  lineHeight: number
  weight: 400 | 500 | 600 | 700 | 800
  /** `display` = Alexandria, `text` = IBM Plex Sans Arabic. */
  family: 'display' | 'text'
}

export const madaTypeScale: Record<MadaTypeVariantName, MadaTypeStyle> = {
  display: { fontSize: 40, lineHeight: 52, weight: 800, family: 'display' },
  largeHeading: {
    fontSize: 30,
    lineHeight: 42,
    weight: 700,
    family: 'display',
  },
  heading: { fontSize: 22, lineHeight: 32, weight: 700, family: 'display' },
  sectionHeading: {
    fontSize: 18,
    lineHeight: 28,
    weight: 500,
    family: 'display',
  },
  headline: { fontSize: 16, lineHeight: 24, weight: 600, family: 'text' },
  bodyLarge: { fontSize: 18, lineHeight: 30, weight: 400, family: 'text' },
  body: { fontSize: 16, lineHeight: 26, weight: 400, family: 'text' },
  bodySmall: { fontSize: 14, lineHeight: 22, weight: 400, family: 'text' },
  label: { fontSize: 14, lineHeight: 20, weight: 600, family: 'text' },
  caption: { fontSize: 13, lineHeight: 20, weight: 400, family: 'text' },
  micro: { fontSize: 12, lineHeight: 16, weight: 500, family: 'text' },
  numeral: { fontSize: 16, lineHeight: 20, weight: 700, family: 'display' },
  numeralLarge: {
    fontSize: 28,
    lineHeight: 32,
    weight: 700,
    family: 'display',
  },
}

/** Durations in ms; easings as cubic-bezier control points; springs for Reanimated-style configs. */
export const motion = {
  duration: { instant: 0, fast: 120, base: 200, slow: 240, gentle: 320 },
  easing: {
    standard: [0.2, 0, 0, 1],
    enter: [0, 0, 0, 1],
    exit: [0.4, 0, 1, 1],
  },
  spring: { save: { damping: 14, stiffness: 220 } },
} as const
