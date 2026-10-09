/**
 * Hawaleak design tokens — the only place color literals live.
 * Heritage palette (crimson / beige / ivory / obsidian) in light and dark,
 * plus the Liquid Glass levels. `__tests__/tokens.test.ts` checks text
 * contrast over every glass level; change both together.
 */

export type SchemeName = 'light' | 'dark'
export type Rgba = readonly [number, number, number, number]
export type GlassLevel = 'thin' | 'regular' | 'thick'

export type CategoryKey = 'PHARMACY' | 'RESTAURANT' | 'CLINIC' | 'CAFE' | 'BARBERSHOP' | 'GYM'
/** One accent per category: `fg` for the icon, `bg` a soft tint behind it. */
export type CategoryAccent = { fg: string; bg: string }

export interface Palette {
  /** Page background under the wash. */
  canvas: string
  /** Flat cards in feeds and lists (content layer — not glass). */
  surface: string
  /** Grouped / pressed / inner panels inside a glass surface. */
  surface2: string
  ink: string
  ink2: string
  /** Tertiary text and icons; decorative, not for body copy. */
  ink3: string
  hairline: string
  brand: string
  onBrand: string
  brandSoft: string
  /** Accent text/icons (active tab, links). */
  accent: string
  success: string
  warning: string
  danger: string
  star: string
  /** Category tile accents (home, search). */
  category: Record<CategoryKey, CategoryAccent>
}

export interface GlassTokens {
  tint: Record<GlassLevel, Rgba>
  border: string
  /** Inner light rim along the top edge. */
  rim: string
  /** Top-down specular highlight [from, to]. */
  specular: readonly [string, string]
  shadow: { color: string; opacity: number; radius: number; offsetY: number }
}

export interface Theme {
  scheme: SchemeName
  colors: Palette
  glass: GlassTokens
  /** Three warm glows the glass refracts (see WashBackground). */
  wash: readonly [string, string, string]
}

export const LIGHT: Theme = {
  scheme: 'light',
  colors: {
    canvas: '#FAF7F2',
    surface: '#FFFFFF',
    surface2: '#F2ECE3',
    ink: '#1A1A1A',
    ink2: '#57514B',
    ink3: '#8C857D',
    hairline: 'rgba(26, 26, 26, 0.08)',
    brand: '#B4232A',
    onBrand: '#FFFFFF',
    brandSoft: 'rgba(180, 35, 42, 0.10)',
    accent: '#A11F25',
    success: '#15803D',
    warning: '#B45309',
    danger: '#B91C1C',
    star: '#D97706',
    category: {
      PHARMACY: { fg: '#0F766E', bg: 'rgba(15, 118, 110, 0.12)' },
      RESTAURANT: { fg: '#C2410C', bg: 'rgba(194, 65, 12, 0.12)' },
      CLINIC: { fg: '#1D4ED8', bg: 'rgba(29, 78, 216, 0.12)' },
      CAFE: { fg: '#8B5E3C', bg: 'rgba(139, 94, 60, 0.14)' },
      BARBERSHOP: { fg: '#7E22CE', bg: 'rgba(126, 34, 206, 0.12)' },
      GYM: { fg: '#4D7C0F', bg: 'rgba(77, 124, 15, 0.14)' },
    },
  },
  glass: {
    tint: {
      thin: [255, 255, 255, 0.5],
      regular: [255, 255, 255, 0.64],
      thick: [255, 255, 255, 0.84],
    },
    border: 'rgba(26, 26, 26, 0.08)',
    rim: 'rgba(255, 255, 255, 0.75)',
    specular: ['rgba(255, 255, 255, 0.38)', 'rgba(255, 255, 255, 0)'],
    shadow: { color: '#1A1A1A', opacity: 0.14, radius: 24, offsetY: 8 },
  },
  wash: ['rgba(180, 35, 42, 0.12)', 'rgba(245, 245, 220, 0.95)', 'rgba(255, 253, 208, 0.7)'],
}

export const DARK: Theme = {
  scheme: 'dark',
  colors: {
    canvas: '#0D0E15',
    surface: '#181A2C',
    surface2: '#22253A',
    ink: '#FFFFFF',
    ink2: '#B4B8C5',
    ink3: '#7C8293',
    hairline: 'rgba(255, 255, 255, 0.10)',
    brand: '#B4232A',
    onBrand: '#FFFFFF',
    brandSoft: 'rgba(255, 167, 161, 0.16)',
    accent: '#FFA7A1',
    success: '#4ADE80',
    warning: '#FBBF24',
    danger: '#F87171',
    star: '#FFC107',
    category: {
      PHARMACY: { fg: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.16)' },
      RESTAURANT: { fg: '#FB923C', bg: 'rgba(251, 146, 60, 0.16)' },
      CLINIC: { fg: '#60A5FA', bg: 'rgba(96, 165, 250, 0.16)' },
      CAFE: { fg: '#D6A47A', bg: 'rgba(214, 164, 122, 0.16)' },
      BARBERSHOP: { fg: '#C084FC', bg: 'rgba(192, 132, 252, 0.16)' },
      GYM: { fg: '#A3E635', bg: 'rgba(163, 230, 53, 0.16)' },
    },
  },
  glass: {
    tint: {
      thin: [24, 26, 44, 0.46],
      regular: [24, 26, 44, 0.6],
      thick: [16, 17, 30, 0.86],
    },
    border: 'rgba(255, 255, 255, 0.10)',
    rim: 'rgba(255, 255, 255, 0.14)',
    specular: ['rgba(255, 255, 255, 0.09)', 'rgba(255, 255, 255, 0)'],
    shadow: { color: '#000000', opacity: 0.5, radius: 28, offsetY: 12 },
  },
  wash: ['rgba(180, 35, 42, 0.24)', 'rgba(255, 167, 161, 0.08)', 'rgba(70, 80, 140, 0.22)'],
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
  veil: 'rgba(13, 14, 21, 0.4)',
  /** Small solid chip over a photo (type tags, icon circles). */
  chip: 'rgba(0, 0, 0, 0.55)',
  chipBorder: 'rgba(255, 255, 255, 0.2)',
  /** Caption panel along the bottom of an image card. */
  panel: 'rgba(13, 14, 21, 0.8)',
  /** Bottom-up fade for full-bleed media screens [top, bottom]. */
  scrim: ['rgba(13, 14, 21, 0)', 'rgba(13, 14, 21, 0.78)'] as const,
  textShadow: 'rgba(0, 0, 0, 0.75)',
  heart: '#FF5A5F',
  star: '#FFC107',
  live: '#22C55E',
}

/** Live crowd level colors, per scheme (badge dots and labels). */
export const crowdColor = (t: Theme, level: 'LOW' | 'MODERATE' | 'HIGH') =>
  level === 'LOW' ? t.colors.success : level === 'MODERATE' ? t.colors.warning : t.colors.danger

export const rgba = ([r, g, b, a]: Rgba) => `rgba(${r}, ${g}, ${b}, ${a})`

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Flatten a translucent layer over an opaque backdrop, as the eye sees it. */
export function compositeOver([r, g, b, a]: Rgba, backdropHex: string): string {
  const [br, bg, bb] = hexToRgb(backdropHex)
  const mix = (top: number, bottom: number) => Math.round(top * a + bottom * (1 - a))
  return '#' + [mix(r, br), mix(g, bg), mix(b, bb)].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** Parse 'rgba(r, g, b, a)' into an Rgba tuple. */
export function parseRgba(value: string): Rgba {
  const [r, g, b, a] = value.match(/[\d.]+/g)!.map(Number)
  return [r, g, b, a ?? 1]
}

/** WCAG 2.x contrast ratio between two opaque hex colors. */
export function contrastRatio(aHex: string, bHex: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = hexToRgb(hex).map((c) => {
      const s = c / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [hi, lo] = [lum(aHex), lum(bHex)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
