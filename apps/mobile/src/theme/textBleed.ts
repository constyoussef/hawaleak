/**
 * Text "bleed": React Native iOS clips a Text to its own box, and Arabic
 * glyphs (the bowl of ج, the dots of ي, hamza) reach past the box the type
 * scale gives them. The type scale's line heights stay as they are; `Text`
 * grows its own box by the bleed (padding) and cancels it with an equal
 * negative margin, so layout is unchanged.
 *
 * Metrics are in em, measured from the font files: the declared ascent and
 * descent (what the line box is built from) and how far the Arabic glyphs
 * actually reach above and below the baseline.
 */
import { FONT, typeScale, type TypeVariant } from './tokens'

export interface FontReach {
  ascent: number
  descent: number
  up: number
  down: number
}

const ALEXANDRIA = { ascent: 0.968, descent: 0.251 }
const PLEX = { ascent: 1.085, descent: 0.415 }

export const FONT_REACH: Record<string, FontReach> = {
  [FONT.displayMedium]: { ...ALEXANDRIA, up: 1.006, down: 0.571 },
  [FONT.displayBold]: { ...ALEXANDRIA, up: 1.076, down: 0.585 },
  [FONT.displayExtraBold]: { ...ALEXANDRIA, up: 1.111, down: 0.593 },
  [FONT.regular]: { ...PLEX, up: 0.904, down: 0.44 },
  [FONT.medium]: { ...PLEX, up: 0.917, down: 0.447 },
  [FONT.semibold]: { ...PLEX, up: 0.925, down: 0.45 },
  [FONT.bold]: { ...PLEX, up: 0.934, down: 0.455 },
}

export interface Bleed {
  top: number
  bottom: number
}

const NONE: Bleed = { top: 0, bottom: 0 }

/** Room (pt) the line box leaves above and below the baseline-relative glyph extent. */
export function boxRoom(
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
): { top: number; bottom: number } | null {
  const m = FONT_REACH[fontFamily]
  if (!m) return null
  const slack = (lineHeight - (m.ascent + m.descent) * fontSize) / 2
  return {
    top: m.ascent * fontSize + slack,
    bottom: m.descent * fontSize + slack,
  }
}

/**
 * Whole points of extra room a text of this font/size/line height needs
 * above and below its box so no glyph is clipped. `scale` is the effective
 * font scale (font size and line height both grow with it).
 */
export function bleedFor(
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
  scale = 1,
): Bleed {
  const m = FONT_REACH[fontFamily]
  const fs = fontSize * scale
  const room = boxRoom(fontFamily, fs, lineHeight * scale)
  if (!m || !room) return NONE
  // Epsilon keeps float noise (e.g. 12.000000001) from costing a whole point.
  const up = (n: number) => Math.ceil(n - 1e-6)
  return {
    top: Math.max(0, up(m.up * fs - room.top)),
    bottom: Math.max(0, up(m.down * fs - room.bottom)),
  }
}

export function bleedForVariant(variant: TypeVariant, scale = 1): Bleed {
  const s = typeScale[variant]
  return bleedFor(s.fontFamily, s.fontSize, s.lineHeight, scale)
}

type Flat = Record<string, unknown>

const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined)

/** First numeric of the specific, axis and shorthand value, in RN's precedence order. */
const side = (flat: Flat, specific: string, axis: string, all: string): number => {
  for (const key of [specific, axis, all]) {
    if (flat[key] !== undefined) return num(flat[key]) ?? 0
  }
  return 0
}

const BORDER_KEYS = [
  'borderWidth',
  'borderTopWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderRightWidth',
  'borderStartWidth',
  'borderEndWidth',
]

/**
 * The style fragment that gives a Text its bleed with zero net layout change:
 * padding grows by the bleed, margin shrinks by it, on top of whatever the
 * caller passed (`flat` is the caller's flattened style, type-scale included).
 * A fixed height / min / max grows by the bleed too (border-box), so the
 * margin box stays the same size. Returns null when nothing can be done
 * without a visible change: a background or border would be drawn in the
 * bigger box, and non-numeric margins or padding (%, 'auto') cannot be added to.
 */
export function bleedStyle(flat: Flat, scale = 1): Flat | null {
  const family = flat.fontFamily
  const fontSize = num(flat.fontSize)
  const lineHeight = num(flat.lineHeight)
  if (typeof family !== 'string' || fontSize === undefined || lineHeight === undefined) return null
  const { top, bottom } = bleedFor(family, fontSize, lineHeight, scale)
  if (top === 0 && bottom === 0) return null
  if (flat.backgroundColor !== undefined && flat.backgroundColor !== 'transparent') return null
  if (BORDER_KEYS.some((k) => num(flat[k]) !== undefined && num(flat[k]) !== 0)) return null
  const raw = [
    'marginTop', 'marginBottom', 'marginVertical', 'margin',
    'paddingTop', 'paddingBottom', 'paddingVertical', 'padding',
  ]
  if (raw.some((k) => flat[k] !== undefined && num(flat[k]) === undefined)) return null

  const out: Flat = {
    marginTop: side(flat, 'marginTop', 'marginVertical', 'margin') - top,
    marginBottom: side(flat, 'marginBottom', 'marginVertical', 'margin') - bottom,
    paddingTop: side(flat, 'paddingTop', 'paddingVertical', 'padding') + top,
    paddingBottom: side(flat, 'paddingBottom', 'paddingVertical', 'padding') + bottom,
  }
  for (const key of ['height', 'minHeight', 'maxHeight']) {
    const v = num(flat[key])
    if (v !== undefined) out[key] = v + top + bottom
  }
  return out
}
