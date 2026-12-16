/**
 * Delivery palette (ADR-057): grown from the Delivery logo (teal to lime on
 * navy). Same token names as the other palettes, plus the route-line colours.
 * Built for outdoor use: every text colour is at least 7:1 on canvas, surface
 * and surface2 in both schemes (`tokens.spec.ts`). Lime is the only action
 * colour and always carries navy text; amber (`closingSoon`) means cash and
 * nothing else; red (`danger`) means danger and nothing else.
 */
import type { PaletteTokens, SchemeName } from './palette'

export interface DeliveryPaletteTokens extends PaletteTokens {
  /** Edge of the lime action fill: navy on Day (lime on white is 1.5:1), lime on Night. */
  brandEdge: string
  /** Soft glow behind the primary action and the active route line. */
  glow: string
  /** Hairline edge of glass panels (a faint light line, not a grey border). */
  hairline: string
  /** Soft light laid over the top of a panel for depth. */
  sheen: string
  /** Pickup dot and the start of the route line (a fill, never text). */
  routeStart: string
  /** Drop-off pin and the end of the route line (a fill, never text). */
  routeEnd: string
  /** Logo secondary teal (fills and illustration). */
  accent2: string
  /** Logo secondary green (fills and illustration). */
  accent3: string
}

const night: DeliveryPaletteTokens = {
  canvas: '#000D18',
  surface: '#041723',
  surface2: '#0C222F',
  surface3: '#172D3B',
  separator: '#2A4152',
  ink: '#EEF5FA',
  ink2: '#A8BAC8',
  ink3: '#A0ADB6',
  brand: '#9EE442',
  brandText: '#A1E34E',
  brandPressed: '#8BD025',
  onBrand: '#000B14',
  brandSoft: '#1A2D00',
  open: '#00D79F',
  openSoft: '#042A2F',
  closingSoon: '#FFC484',
  closingSoonSoft: '#2E2410',
  closed: '#A0ADB6',
  danger: '#FF8B7D',
  dangerSoft: '#3B1218',
  info: '#BABADA',
  infoSoft: '#1A2238',
  brandEdge: '#9EE442',
  glow: 'rgba(158, 228, 66, 0.32)',
  hairline: 'rgba(238, 245, 250, 0.12)',
  sheen: 'rgba(238, 245, 250, 0.06)',
  routeStart: '#51DFBB',
  routeEnd: '#9EE442',
  accent2: '#51DFBB',
  accent3: '#6AAB57',
}

const day: DeliveryPaletteTokens = {
  canvas: '#F0F7FC',
  surface: '#FCFEFF',
  surface2: '#E5EEF5',
  surface3: '#D8E3EB',
  separator: '#9FB2C0',
  ink: '#081822',
  ink2: '#364B59',
  ink3: '#414F59',
  brand: '#9EE442',
  brandText: '#375600',
  brandPressed: '#8BD025',
  onBrand: '#000B14',
  brandSoft: '#DEF1CE',
  open: '#005940',
  openSoft: '#DDF0EA',
  closingSoon: '#6F4400',
  closingSoonSoft: '#FFF0CF',
  closed: '#414F59',
  danger: '#9B130E',
  dangerSoft: '#FFEDEB',
  info: '#4B4B65',
  infoSoft: '#EEF0F8',
  brandEdge: '#081822',
  glow: 'rgba(158, 228, 66, 0.40)',
  hairline: 'rgba(8, 24, 34, 0.14)',
  sheen: 'rgba(255, 255, 255, 0.70)',
  routeStart: '#00997C',
  routeEnd: '#579744',
  accent2: '#00997C',
  accent3: '#579744',
}

export const deliveryPalettes: Record<SchemeName, DeliveryPaletteTokens> = {
  light: day,
  dark: night,
}
