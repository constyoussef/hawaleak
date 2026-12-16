/**
 * Business palette ("الواجهة", the shop front): colours grown from the
 * Business logo (ADR-057). Same token names as the other palettes plus the
 * shop-front extras. Exact values and ratios are checked in `business.spec.ts`.
 *
 * Rules (ADR-057): cyan means "live" (open, connected) and is never the only
 * signal on Day; gold is for money, plans and limits only and never sits
 * beside a status; the sign is always dark so it can glow in both schemes.
 */
import type { PaletteTokens, SchemeName } from './palette'

export interface BusinessPaletteTokens extends PaletteTokens {
  /** Cyan fill: the lit sign, the open switch track. Never text on Day. */
  live: string
  /** Text and icons on `live`. */
  onLive: string
  /** Cyan as text (derived darker on Day so it passes AA). Same as `open`. */
  liveText: string
  /** Gold fill: plans, limits and money only. */
  gold: string
  /** Text and icons on `gold`. */
  onGold: string
  /** Gold as text (derived darker on Day). */
  goldText: string
  goldSoft: string
  /** The shop sign: always dark. */
  sign: string
  /** Text on the sign and on dark scrims over photos. */
  onSign: string
  /** Name on a lit sign. */
  signLit: string
  /** Name on a dimmed sign (closed). */
  signDim: string
  /** Awning stripes, open. */
  awningA: string
  awningB: string
  /** Panels (glass in Night, white in Day) and their light hairline. Fills only; never text. */
  panel: string
  panelBorder: string
  /** Soft colour glows behind the sign (alpha colours). Decorative only. */
  glowLive: string
  glowBlue: string
  /** Sheen on top of a panel or the awning, and the shade under it (alpha colours). */
  highlight: string
  shade: string
  /** Awning stripes, closed (desaturated). */
  awningDimA: string
  awningDimB: string
}

const light: BusinessPaletteTokens = {
  canvas: '#F3F6FD',
  surface: '#FDFDFF',
  surface2: '#E9EDF6',
  surface3: '#DCE2EF',
  separator: '#D0D4DF',
  ink: '#101524',
  ink2: '#3F475B',
  ink3: '#5C6375',
  brand: '#1A5EE6',
  brandText: '#2660D5',
  brandPressed: '#1449BD',
  onBrand: '#FFFFFF',
  brandSoft: '#DEEAFF',
  open: '#00727F',
  openSoft: '#D9F3F7',
  closingSoon: '#A84D08',
  closingSoonSoft: '#FBEBDD',
  closed: '#5C6375',
  danger: '#B41610',
  dangerSoft: '#FBE4E1',
  info: '#3A5688',
  infoSoft: '#E3EAF7',
  live: '#32D0EA',
  onLive: '#030619',
  liveText: '#00727F',
  gold: '#FBB824',
  onGold: '#030619',
  goldText: '#8A6200',
  goldSoft: '#FDF1D2',
  sign: '#030619',
  onSign: '#F0F3FA',
  signLit: '#32D0EA',
  signDim: '#8A92AA',
  awningA: '#1A5EE6',
  awningB: '#DEEAFF',
  awningDimA: '#4B5675',
  awningDimB: '#C9CEDB',
  panel: '#FFFFFF',
  panelBorder: '#D7DCEA',
  glowLive: 'rgba(50, 208, 234, 0.16)',
  glowBlue: 'rgba(26, 94, 230, 0.12)',
  highlight: 'rgba(255, 255, 255, 0.35)',
  shade: 'rgba(3, 6, 25, 0.22)',
}

const dark: BusinessPaletteTokens = {
  canvas: '#050818',
  surface: '#0E1425',
  surface2: '#181E31',
  surface3: '#232A40',
  separator: '#2A3144',
  ink: '#F0F3FA',
  ink2: '#B0B7CA',
  ink3: '#9298A8',
  brand: '#1A5EE6',
  brandText: '#4986FE',
  brandPressed: '#3B79F0',
  onBrand: '#FFFFFF',
  brandSoft: '#0E2147',
  open: '#32D0EA',
  openSoft: '#0B2A33',
  closingSoon: '#FDA04C',
  closingSoonSoft: '#33210F',
  closed: '#9298A8',
  danger: '#FF7362',
  dangerSoft: '#3A1A1A',
  info: '#9DB7E8',
  infoSoft: '#16213C',
  live: '#32D0EA',
  onLive: '#030619',
  liveText: '#32D0EA',
  gold: '#FBB824',
  onGold: '#030619',
  goldText: '#FBB824',
  goldSoft: '#2E2410',
  sign: '#030619',
  onSign: '#F0F3FA',
  signLit: '#32D0EA',
  signDim: '#8A92AA',
  awningA: '#1A5EE6',
  awningB: '#10224F',
  awningDimA: '#2B3350',
  awningDimB: '#1A2036',
  panel: 'rgba(255, 255, 255, 0.055)',
  panelBorder: 'rgba(255, 255, 255, 0.10)',
  glowLive: 'rgba(50, 208, 234, 0.20)',
  glowBlue: 'rgba(26, 94, 230, 0.28)',
  highlight: 'rgba(255, 255, 255, 0.16)',
  shade: 'rgba(3, 6, 25, 0.45)',
}

export const businessPalettes: Record<SchemeName, BusinessPaletteTokens> = {
  light,
  dark,
}
