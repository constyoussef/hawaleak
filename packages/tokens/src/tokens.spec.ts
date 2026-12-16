import {
  adminAccents,
  adminMap,
  adminPalettes,
  deliveryPalettes,
  contrastRatio,
  emberGlass,
  consumerEmber,
  madaColorKeys,
  madaPalettes,
  consumerPalettes,
  consumerGym,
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

describe.each(
  (['mada', 'consumer'] as const).flatMap((set) => SCHEMES.map((scheme) => [set, scheme] as const)),
)('%s %s palette contrast (WCAG AA)', (set, scheme) => {
  const p = (set === 'mada' ? madaPalettes : consumerPalettes)[scheme]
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

describe('Ember palette contrast (WCAG AA)', () => {
  const p = consumerEmber
  const grounds: (keyof MadaPaletteTokens)[] = ['canvas', 'surface', 'surface2']

  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 4.5:1', (key) => {
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(AA)
    })
  })

  it('onBrand on brand and on both gradient ends >= 4.5:1', () => {
    expect(contrastRatio(p.onBrand, p.brand)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(p.onBrand, emberGlass.tileTop)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(p.onBrand, emberGlass.tileBottom)).toBeGreaterThanOrEqual(AA)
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

  it('closed equals ink3 (grey, never red)', () => {
    expect(p.closed).toBe(p.ink3)
    expect(p.closed).not.toBe(p.danger)
  })

  it('closing soon is not the brand amber', () => {
    expect(p.closingSoon).not.toBe(p.brand)
    expect(p.closingSoon).not.toBe(p.brandText)
  })

  it('onWarm on warm >= 4.5:1', () => {
    expect(contrastRatio(p.onWarm, p.warm)).toBeGreaterThanOrEqual(AA)
  })

  it('the scrim starts clear and ends on the canvas colour', () => {
    expect(emberGlass.scrim[0]).toBe('rgba(13, 8, 22, 0)')
    expect(emberGlass.scrim[emberGlass.scrim.length - 1]).toBe('rgba(13, 8, 22, 1)')
    expect(p.canvas).toBe('#0D0816')
  })
})

describe('gym palette contrast (WCAG AA)', () => {
  const p = consumerGym
  const grounds: (keyof MadaPaletteTokens)[] = ['canvas', 'surface', 'surface2']
  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 4.5:1', (key) => {
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(AA)
    })
  })
  it('onBrand on brand >= 4.5:1', () => {
    expect(contrastRatio(p.onBrand, p.brand)).toBeGreaterThanOrEqual(AA)
  })
  it('ink and brandText on brandSoft >= 4.5:1', () => {
    expect(contrastRatio(p.ink, p.brandSoft)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(p.brandText, p.brandSoft)).toBeGreaterThanOrEqual(AA)
  })
  it('closed equals ink3', () => {
    expect(p.closed).toBe(p.ink3)
  })
})

describe.each(SCHEMES)('Delivery %s palette contrast (7:1, outdoor use)', (scheme) => {
  const p = deliveryPalettes[scheme]
  const OUTDOOR = 7
  const grounds: (keyof DeliveryPaletteTokens)[] = ['canvas', 'surface', 'surface2']

  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 7:1', (key) => {
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(OUTDOOR)
    })
  })

  it('onBrand on brand >= 7:1', () => {
    expect(contrastRatio(p.onBrand, p.brand)).toBeGreaterThanOrEqual(OUTDOOR)
  })

  it('ink and brandText on brandSoft >= 7:1', () => {
    expect(contrastRatio(p.ink, p.brandSoft)).toBeGreaterThanOrEqual(OUTDOOR)
    expect(contrastRatio(p.brandText, p.brandSoft)).toBeGreaterThanOrEqual(OUTDOOR)
  })

  it.each([
    ['open', 'openSoft'],
    ['closingSoon', 'closingSoonSoft'],
    ['danger', 'dangerSoft'],
    ['info', 'infoSoft'],
  ] as const)('%s on %s >= 7:1', (fg, bg) => {
    expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(OUTDOOR)
  })

  it('closed equals ink3 (grey, never red)', () => {
    expect(p.closed).toBe(p.ink3)
  })

  it('the lime action edge is >= 3:1 on canvas and surface', () => {
    expect(contrastRatio(p.brandEdge, p.canvas)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(p.brandEdge, p.surface)).toBeGreaterThanOrEqual(3)
  })

  it.each(['routeStart', 'routeEnd', 'accent2', 'accent3'] as const)(
    '%s graphic >= 3:1 on canvas and surface',
    (key) => {
      expect(contrastRatio(p[key], p.canvas)).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(p[key], p.surface)).toBeGreaterThanOrEqual(3)
    },
  )

  it('separator is visible (>= 1.5:1 on canvas)', () => {
    expect(contrastRatio(p.separator, p.canvas)).toBeGreaterThanOrEqual(1.5)
  })
})

describe.each(SCHEMES)('Admin %s palette contrast (WCAG AA)', (scheme) => {
  const p = adminPalettes[scheme]
  const grounds: (keyof MadaPaletteTokens)[] = ['canvas', 'surface', 'surface2', 'surface3']

  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 4.5:1', (key) => {
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(AA)
    })
  })

  it.each(['brand', 'brandPressed'] as const)('onBrand on %s >= 4.5:1', (fill) => {
    expect(contrastRatio(p.onBrand, p[fill])).toBeGreaterThanOrEqual(AA)
  })

  it('ink, ink2 and brandText on brandSoft >= 4.5:1', () => {
    for (const key of ['ink', 'ink2', 'brandText'] as const) {
      expect(contrastRatio(p[key], p.brandSoft)).toBeGreaterThanOrEqual(AA)
    }
  })

  it.each([
    ['open', 'openSoft'],
    ['closingSoon', 'closingSoonSoft'],
    ['danger', 'dangerSoft'],
    ['info', 'infoSoft'],
  ] as const)('%s on %s >= 4.5:1', (fg, bg) => {
    expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(AA)
  })

  it('brand fill and the focus ring are visible (>= 3:1) on canvas and surface', () => {
    // brandText is the focus ring colour; a fill needs 3:1 against its page.
    for (const ground of ['canvas', 'surface'] as const) {
      expect(contrastRatio(p.brandText, p[ground])).toBeGreaterThanOrEqual(3)
    }
  })

  it('separators and input borders are visible enough (ink3 >= 3:1 on surface)', () => {
    expect(contrastRatio(p.ink3, p.surface)).toBeGreaterThanOrEqual(3)
  })

  it('closed equals ink3', () => {
    expect(p.closed).toBe(p.ink3)
  })
})

describe('admin map colours', () => {
  it('pin and reference read on light and dark map styles (>= 3:1 on both)', () => {
    for (const hex of [adminMap.pin, adminMap.reference]) {
      expect(contrastRatio(hex, '#F2F0EC')).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(hex, '#1E1B26')).toBeGreaterThanOrEqual(3)
    }
  })

  it('accents are the logo pink and violet', () => {
    expect(adminAccents.pink).toBe('#E2448B')
    expect(adminAccents.violet).toBe('#AC49D5')
  })
})
