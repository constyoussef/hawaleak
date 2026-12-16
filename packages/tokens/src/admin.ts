/**
 * The super admin's palette (ADR-057): the Hawaleak logo palette used by the
 * consumer app, tuned for a calm, dense work tool. Day (light) is the default,
 * a cool violet-white with white panels; Night is a designed near-black
 * purple. The action colour is the logo orange with dark text (a fill); pink
 * and violet are small accents only and never carry text. Status colours keep
 * their meaning (open green, closing-soon amber, closed grey, danger crimson).
 *
 * The values equal the consumer palette (`consumerPalettes` on the mobile
 * branch), except Day's closing-soon amber, one step darker so it also clears
 * AA on surface3; this file is the web export so the web does not import mobile
 * code. Same keys as `madaPalettes`, so the CSS variables and the Tailwind
 * preset need no new class names. AA-tested in tokens.spec.ts.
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
  closingSoon: '#7A5A00',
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

export const adminPalettes: Record<SchemeName, MadaPaletteTokens> = {
  light,
  dark,
}

/** The logo's accents: small marks only (a stripe, a dot); never text, never an action. */
export const adminAccents = {
  pink: '#E2448B',
  violet: '#AC49D5',
} as const

/**
 * Map colours for the admin (Mapbox takes plain hex, not CSS variables).
 * `pin` is the place pin and the area outline, `reference` is a neighbouring
 * pin. Both read on light and dark map styles.
 */
export const adminMap = {
  pin: '#E0560F',
  pinFill: '#FA661C',
  reference: '#7A7390',
  referenceFill: '#9A95A6',
} as const
