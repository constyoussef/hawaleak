import {
  contrastRatio,
  madaColorKeys,
  madaPalettes,
  madaTypeScale,
  palettes,
  type ColorKey,
  type MadaPaletteTokens,
  type PaletteTokens,
  type SchemeName,
} from './index'

const AA = 4.5
/**
 * Approved values that miss 4.5:1 on surface2 (sunken panels, pressed rows).
 * Still >= 4.0; flagged for design review, so don't use these as body text
 * on surface2. Remove an entry once the colour is adjusted.
 */
const BELOW_AA_ON_SURFACE2: Record<SchemeName, (keyof PaletteTokens)[]> = {
  light: [],
  dark: [],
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

describe.each(SCHEMES)('Mada %s palette contrast (WCAG AA)', (scheme) => {
  const p = madaPalettes[scheme]
  const grounds: (keyof MadaPaletteTokens)[] = ['canvas', 'surface', 'surface2']

  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 4.5:1', (key) => {
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(AA)
    })
  })

  it('onBrand on brand >= 4.5:1', () => {
    expect(contrastRatio(p.onBrand, p.brand)).toBeGreaterThanOrEqual(AA)
  })

  it('onWarm on warm >= 4.5:1', () => {
    expect(contrastRatio(p.onWarm, p.warm)).toBeGreaterThanOrEqual(AA)
  })

  it('ink and brandText on brandSoft >= 4.5:1', () => {
    expect(contrastRatio(p.ink, p.brandSoft)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(p.brandText, p.brandSoft)).toBeGreaterThanOrEqual(AA)
  })

  it.each([
    ['open', 'openSoft'],
    ['closingSoon', 'closingSoonSoft'],
    ['danger', 'dangerSoft'],
    ['info', 'infoSoft'],
  ] as const)('%s on %s >= 4.5:1', (fg, bg) => {
    expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(AA)
  })

  it('closed equals ink3', () => {
    expect(p.closed).toBe(p.ink3)
  })

  it.each(Object.keys(madaColorKeys) as ColorKey[])(
    'category %s glyph >= 3:1 on canvas and surface',
    (key) => {
      const { fg } = madaColorKeys[key][scheme]
      expect(contrastRatio(fg, p.canvas)).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(fg, p.surface)).toBeGreaterThanOrEqual(3)
    },
  )
})

describe('madaTypeScale', () => {
  it.each(['body', 'bodyLarge', 'bodySmall'] as const)(
    '%s keeps an Arabic-friendly line height (>= 1.55)',
    (v) => {
      const s = madaTypeScale[v]
      expect(s.family).toBe('text')
      expect(s.lineHeight / s.fontSize).toBeGreaterThanOrEqual(1.55)
    },
  )
})
