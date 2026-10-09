import {
  THEMES,
  compositeOver,
  contrastRatio,
  parseRgba,
  type GlassLevel,
  type SchemeName,
} from '../tokens'

const AA_BODY = 4.5
const AA_LARGE = 3
const LEVELS: GlassLevel[] = ['thin', 'regular', 'thick']
const SCHEMES: SchemeName[] = ['light', 'dark']

/** What glass can sit over: the canvas, the wash at its strongest, and photos. */
function backdrops(scheme: SchemeName) {
  const t = THEMES[scheme]
  const washPeak = compositeOver(parseRgba(t.wash[0]), t.colors.canvas)
  return { canvas: t.colors.canvas, washPeak, photoLight: '#FFFFFF', photoMid: '#808080', photoDark: '#000000' }
}

describe.each(SCHEMES)('%s theme', (scheme) => {
  const t = THEMES[scheme]
  const { canvas, washPeak, ...photos } = backdrops(scheme)

  it.each(LEVELS)('ink and ink2 are readable on %s glass over the page', (level) => {
    for (const backdrop of [canvas, washPeak]) {
      const glass = compositeOver(t.glass.tint[level], backdrop)
      expect(contrastRatio(t.colors.ink, glass)).toBeGreaterThanOrEqual(AA_BODY)
      expect(contrastRatio(t.colors.ink2, glass)).toBeGreaterThanOrEqual(AA_BODY)
    }
  })

  it('ink and ink2 are readable on thick glass over any photo', () => {
    for (const photo of Object.values(photos)) {
      const glass = compositeOver(t.glass.tint.thick, photo)
      expect(contrastRatio(t.colors.ink, glass)).toBeGreaterThanOrEqual(AA_BODY)
      expect(contrastRatio(t.colors.ink2, glass)).toBeGreaterThanOrEqual(AA_BODY)
    }
  })

  it('ink stays at least large-text readable on regular glass over any photo', () => {
    for (const photo of Object.values(photos)) {
      const glass = compositeOver(t.glass.tint.regular, photo)
      expect(contrastRatio(t.colors.ink, glass)).toBeGreaterThanOrEqual(AA_LARGE)
    }
  })

  it('text on flat surfaces and the canvas meets AA', () => {
    for (const bg of [t.colors.canvas, t.colors.surface, t.colors.surface2]) {
      expect(contrastRatio(t.colors.ink, bg)).toBeGreaterThanOrEqual(AA_BODY)
      expect(contrastRatio(t.colors.ink2, bg)).toBeGreaterThanOrEqual(AA_BODY)
      expect(contrastRatio(t.colors.accent, bg)).toBeGreaterThanOrEqual(AA_BODY)
    }
  })

  it('category icons are visible on flat surfaces', () => {
    for (const { fg } of Object.values(t.colors.category)) {
      expect(contrastRatio(fg, t.colors.surface)).toBeGreaterThanOrEqual(AA_LARGE)
    }
  })

  it('brand buttons are readable', () => {
    expect(contrastRatio(t.colors.onBrand, t.colors.brand)).toBeGreaterThanOrEqual(AA_BODY)
  })
})

describe('compositeOver', () => {
  it('blends by alpha', () => {
    expect(compositeOver([255, 255, 255, 0.5], '#000000')).toBe('#808080')
    expect(compositeOver([0, 0, 0, 1], '#ffffff')).toBe('#000000')
    expect(compositeOver([0, 0, 0, 0], '#123456')).toBe('#123456')
  })
})

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })
})
