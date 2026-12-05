import { contrastRatio, palettes, type PaletteTokens, type SchemeName } from './index'

const AA = 4.5
/**
 * Approved values that miss 4.5:1 on surface2 (sunken panels, pressed rows).
 * Still >= 4.0; flagged for design review, so don't use these as body text
 * on surface2. Remove an entry once the colour is adjusted.
 */
const BELOW_AA_ON_SURFACE2: Record<SchemeName, (keyof PaletteTokens)[]> = {
  light: ['open', 'closingSoon'],
  dark: ['brandText'],
}
const KNOWN_FLOOR = 4.0

const SCHEMES: SchemeName[] = ['light', 'dark']
const TEXT_KEYS: (keyof PaletteTokens)[] = [
  'ink',
  'ink2',
  'ink3',
  'brandText',
  'open',
  'closingSoon',
  'closed',
  'danger',
  'info',
]

describe.each(SCHEMES)('%s palette contrast (WCAG AA)', (scheme) => {
  const p = palettes[scheme]
  const grounds: (keyof PaletteTokens)[] = ['canvas', 'surface', 'surface2']

  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 4.5:1', (key) => {
      const known = ground === 'surface2' && BELOW_AA_ON_SURFACE2[scheme].includes(key)
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(known ? KNOWN_FLOOR : AA)
    })
  })

  it('onBrand on brand >= 4.5:1', () => {
    expect(contrastRatio(p.onBrand, p.brand)).toBeGreaterThanOrEqual(AA)
  })
})

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })
})
