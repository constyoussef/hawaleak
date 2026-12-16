/**
 * The consumer app's palette, taken from the Hawaleak logo (colour study in
 * the redesign docs): a near-black purple night, a cool violet-white day, and
 * the logo's ORANGE as the action colour (it is the largest colour in the
 * logo). Pink (#E2448B) and violet (#AC49D5) are accents only (the slogan arc,
 * the active tab dot, hero motifs) and gold (#F78E2E) is `warm`. Business and
 * Delivery keep `madaPalettes`.
 *
 * `danger` sits towards crimson-rose so it stays apart from the orange brand;
 * it is always paired with an icon and words. Every pair is AA-tested in
 * tokens.spec.ts.
 */
import type { SchemeName } from './palette'
import type { MadaPaletteTokens } from './mada'

const dark: MadaPaletteTokens = {
  canvas: '#0D0816',
  surface: '#171121',
  surface2: '#221C2D',
  surface3: '#2D2639',
  separator: '#342E40',
  ink: '#F4F2F9',
  ink2: '#BAB4C7',
  ink3: '#9A95A6',
  brand: '#FA661C',
  brandText: '#FF8F57',
  brandPressed: '#E0560F',
  onBrand: '#1A0A12',
  brandSoft: '#3A1A12',
  open: '#42D77B',
  openSoft: '#12301F',
  closingSoon: '#FFC845',
  closingSoonSoft: '#35290F',
  closed: '#9A95A6',
  danger: '#FF6E86',
  dangerSoft: '#3A1420',
  info: '#A4C2D8',
  infoSoft: '#1B2630',
  warm: '#F78E2E',
  warmSoft: '#3F2A14',
  onWarm: '#1A0A12',
  sage: '#7E8C74',
}

const light: MadaPaletteTokens = {
  canvas: '#F7F4FC',
  surface: '#FEFDFF',
  surface2: '#EEEBF4',
  surface3: '#E3DFEB',
  separator: '#D6D2DD',
  ink: '#181322',
  ink2: '#4A4458',
  ink3: '#666072',
  brand: '#FA661C',
  brandText: '#B03F00',
  brandPressed: '#E0560F',
  onBrand: '#1A0A12',
  brandSoft: '#FFE3D3',
  open: '#005F2E',
  openSoft: '#DDF1E4',
  closingSoon: '#836100',
  closingSoonSoft: '#F7ECCB',
  closed: '#666072',
  danger: '#C4123F',
  dangerSoft: '#FBE0E4',
  info: '#3E596C',
  infoSoft: '#E1EAF0',
  warm: '#F78E2E',
  warmSoft: '#FDE0C2',
  onWarm: '#181322',
  sage: '#A6B49B',
}

export const consumerPalettes: Record<SchemeName, MadaPaletteTokens> = {
  light,
  dark,
}

/** The logo's accents: not action colours, never carry text. */
export const consumerAccents = {
  pink: '#E2448B',
  violet: '#AC49D5',
  /** The logo gradient, top to bottom: pink, coral, orange, gold. Once per screen at most. */
  gradient: ['#E2448B', '#E74E4C', '#FA661C', '#F78E2E'] as const,
} as const

/**
 * The gym world's palette: always dark, a deeper purple-black than the app's
 * night, with the logo's pink as its action colour (a fill with dark text).
 * Same keys as the consumer palettes. AA-tested in tokens.spec.ts.
 */
export const consumerGym: MadaPaletteTokens = {
  ...dark,
  canvas: '#07040C',
  surface: '#100A18',
  surface2: '#191222',
  surface3: '#241B30',
  separator: '#2B2238',
  brand: '#E2448B',
  brandText: '#FF6FB0',
  brandPressed: '#C93378',
  onBrand: '#14060E',
  brandSoft: '#3A0F26',
  onWarm: '#14060E',
}

/**
 * "Ember": the restaurants world. Always dark and the app's own night: the
 * consumer Night palette unchanged, so the action colour is the logo orange
 * with dark text. Same keys as every palette, so shared components restyle
 * themselves inside it.
 */
export const consumerEmber: MadaPaletteTokens = { ...dark }

/**
 * Translucent values for Ember's glass panels, glows and scrims. No blur
 * (that needs a native module, and this ships over the air): a light fill, a
 * light 1px edge and a faint top sheen carry the glass look instead. Fills
 * are tinted lavender from the purple canvas; glows and the active edge are
 * the logo orange. Gradient stops are alpha steps of the canvas (#0D0816) so
 * a scrim always lands on the exact canvas colour.
 */
export const emberGlass = {
  fill: 'rgba(236, 226, 255, 0.07)',
  fillStrong: 'rgba(236, 226, 255, 0.12)',
  border: 'rgba(226, 214, 255, 0.16)',
  borderActive: 'rgba(250, 102, 28, 0.7)',
  /** Nearly opaque panel: floating bars and panels that sit over photos (surface, 94%). */
  bar: 'rgba(23, 17, 33, 0.94)',
  /** Top highlight of a glass panel [top, bottom]. */
  sheen: ['rgba(236, 226, 255, 0.09)', 'rgba(236, 226, 255, 0)'] as const,
  /** Orange glows for radial gradients [centre, edge]. */
  glow: ['rgba(250, 102, 28, 0.34)', 'rgba(250, 102, 28, 0)'] as const,
  glowSoft: ['rgba(250, 102, 28, 0.16)', 'rgba(250, 102, 28, 0)'] as const,
  /** Selected tile and primary button gradient [top, bottom]. */
  tileTop: '#FF7A2E',
  tileBottom: '#FA661C',
  /** Canvas alpha 0 -> 0.6 -> 1: fades a photo into the page. */
  scrim: ['rgba(13, 8, 22, 0)', 'rgba(13, 8, 22, 0.6)', 'rgba(13, 8, 22, 1)'] as const,
  /** Canvas alpha 0.7 -> 0: a veil under floating buttons at the top of a photo. */
  scrimTop: ['rgba(13, 8, 22, 0.7)', 'rgba(13, 8, 22, 0)'] as const,
  /** An even dim over a photo (closed places). */
  dim: 'rgba(13, 8, 22, 0.55)',
}
