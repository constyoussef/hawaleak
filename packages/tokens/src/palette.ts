/**
 * "Quiet Heritage" palette: the single source of truth for colour across
 * mobile and web. `tokens.spec.ts` checks WCAG AA on every text pair.
 */

export type SchemeName = 'light' | 'dark'

export interface PaletteTokens {
  canvas: string
  surface: string
  surface2: string
  surface3: string
  separator: string
  ink: string
  ink2: string
  ink3: string
  /** Fills (buttons, badges); white text sits on it. */
  brand: string
  /** Brand-coloured text and icons on canvas/surface. */
  brandText: string
  brandPressed: string
  onBrand: string
  brandSoft: string
  open: string
  openSoft: string
  closingSoon: string
  closingSoonSoft: string
  /** Closed is grey, never red. */
  closed: string
  /** Errors and destructive actions only. */
  danger: string
  dangerSoft: string
  info: string
  infoSoft: string
}

export const light: PaletteTokens = {
  canvas: '#FAF8F5',
  surface: '#FFFFFF',
  surface2: '#F3EFE9',
  surface3: '#EAE4DB',
  separator: '#E7E2DA',
  ink: '#1C1917',
  ink2: '#57534E',
  ink3: '#6F6862',
  brand: '#A3202A',
  brandText: '#A3202A',
  brandPressed: '#861A22',
  onBrand: '#FFFFFF',
  brandSoft: '#F8E9E9',
  open: '#15803D',
  openSoft: '#E8F5EC',
  closingSoon: '#B45309',
  closingSoonSoft: '#FDF1E4',
  closed: '#6F6862',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  info: '#1D4ED8',
  infoSoft: '#E8EEFC',
}

export const dark: PaletteTokens = {
  canvas: '#0F0E0D',
  surface: '#1A1917',
  surface2: '#242220',
  surface3: '#2E2B28',
  separator: '#2F2C29',
  ink: '#F5F3F0',
  ink2: '#B8B2AA',
  ink3: '#958E86',
  brand: '#B3262F',
  brandText: '#E0565E',
  brandPressed: '#8F1E26',
  onBrand: '#FFFFFF',
  brandSoft: '#3A1A1C',
  open: '#4ADE80',
  openSoft: '#12301E',
  closingSoon: '#FBBF24',
  closingSoonSoft: '#3A2A0E',
  closed: '#958E86',
  danger: '#F87171',
  dangerSoft: '#3A1717',
  info: '#7AA2F7',
  infoSoft: '#17213A',
}

export const palettes = { light, dark } as const

export type ColorKey =
  | 'teal'
  | 'blue'
  | 'orange'
  | 'brown'
  | 'violet'
  | 'olive'
  | 'indigo'
  | 'cyan'

export interface ColorKeyTone {
  /** Icon / glyph colour. */
  fg: string
  /** Soft tint behind the icon (fg at 12-16% alpha). */
  bg: string
}

export const colorKeys: Record<ColorKey, Record<SchemeName, ColorKeyTone>> = {
  teal: {
    light: { fg: '#0F766E', bg: 'rgba(15, 118, 110, 0.12)' },
    dark: { fg: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.16)' },
  },
  blue: {
    light: { fg: '#1D4ED8', bg: 'rgba(29, 78, 216, 0.12)' },
    dark: { fg: '#7AA2F7', bg: 'rgba(122, 162, 247, 0.16)' },
  },
  orange: {
    light: { fg: '#C2410C', bg: 'rgba(194, 65, 12, 0.12)' },
    dark: { fg: '#FB923C', bg: 'rgba(251, 146, 60, 0.16)' },
  },
  brown: {
    light: { fg: '#8B5E3C', bg: 'rgba(139, 94, 60, 0.14)' },
    dark: { fg: '#C8A07E', bg: 'rgba(200, 160, 126, 0.16)' },
  },
  violet: {
    light: { fg: '#7E22CE', bg: 'rgba(126, 34, 206, 0.12)' },
    dark: { fg: '#C084FC', bg: 'rgba(192, 132, 252, 0.16)' },
  },
  olive: {
    light: { fg: '#4D7C0F', bg: 'rgba(77, 124, 15, 0.14)' },
    dark: { fg: '#A3E635', bg: 'rgba(163, 230, 53, 0.16)' },
  },
  indigo: {
    light: { fg: '#4338CA', bg: 'rgba(67, 56, 202, 0.12)' },
    dark: { fg: '#A5B4FC', bg: 'rgba(165, 180, 252, 0.16)' },
  },
  cyan: {
    light: { fg: '#0E7490', bg: 'rgba(14, 116, 144, 0.12)' },
    dark: { fg: '#67E8F9', bg: 'rgba(103, 232, 249, 0.16)' },
  },
}
