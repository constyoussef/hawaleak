import { THEMES, contrastRatio, type SchemeName } from '../tokens'

const AA_BODY = 4.5
const AA_LARGE = 3
const SCHEMES: SchemeName[] = ['light', 'dark']

describe.each(SCHEMES)('%s theme', (scheme) => {
  const t = THEMES[scheme]
  const backgrounds = {
    canvas: t.colors.canvas,
    surface: t.colors.surface,
    surface2: t.colors.surface2,
  }

  it.each(Object.entries(backgrounds))(
    'ink, ink2 and accent meet AA over %s',
    (_name, bg) => {
      expect(contrastRatio(t.colors.ink, bg)).toBeGreaterThanOrEqual(AA_BODY)
      expect(contrastRatio(t.colors.ink2, bg)).toBeGreaterThanOrEqual(AA_BODY)
      expect(contrastRatio(t.colors.accent, bg)).toBeGreaterThanOrEqual(AA_BODY)
    },
  )

  it('category icons are visible on flat surfaces', () => {
    for (const { fg } of Object.values(t.colors.category)) {
      expect(contrastRatio(fg, t.colors.surface)).toBeGreaterThanOrEqual(
        AA_LARGE,
      )
    }
  })

  it('brand buttons are readable', () => {
    expect(
      contrastRatio(t.colors.onBrand, t.colors.brand),
    ).toBeGreaterThanOrEqual(AA_BODY)
  })

  it('every elevation level pairs shadow props with an Android elevation', () => {
    for (const level of Object.values(t.elevation)) {
      expect(level.shadowOpacity).toBeGreaterThan(0)
      expect(level.elevation).toBeGreaterThan(0)
    }
    expect(t.elevation.card.elevation).toBeLessThan(
      t.elevation.raised.elevation,
    )
    expect(t.elevation.raised.elevation).toBeLessThan(
      t.elevation.overlay.elevation,
    )
  })
})

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })
})
