import { DARK, EMBER, GLASS, LIGHT, THEMES, contrastRatio, typeScale, type SchemeName } from '../tokens'

const AA_BODY = 4.5
const AA_LARGE = 3
// Approved values that sit just under 4.5:1 on surface2 (see @hawaleak/tokens spec).
const KNOWN_BELOW_AA_ON_SURFACE2: Record<SchemeName, readonly string[]> = {
  light: [],
  dark: [],
}
const KNOWN_FLOOR = 4.0

const SCHEMES: SchemeName[] = ['light', 'dark']

describe.each(SCHEMES)('%s theme', (scheme) => {
  const t = THEMES[scheme]
  const backgrounds = {
    canvas: t.colors.canvas,
    surface: t.colors.surface,
    surface2: t.colors.surface2,
  }

  it.each(Object.entries(backgrounds))(
    'text and status colours meet AA over %s',
    (name, bg) => {
      const c = t.colors
      const keys = [
        'ink',
        'ink2',
        'ink3',
        'accent',
        'brandText',
        'open',
        'closingSoon',
        'closed',
        'danger',
        'info',
      ] as const
      for (const key of keys) {
        const known =
          name === 'surface2' &&
          (KNOWN_BELOW_AA_ON_SURFACE2[scheme] as readonly string[]).includes(key)
        expect(contrastRatio(c[key], bg)).toBeGreaterThanOrEqual(
          known ? KNOWN_FLOOR : AA_BODY,
        )
      }
    },
  )

  it('ink and ink2 are readable on the warmSoft context band', () => {
    const c = t.colors
    expect(contrastRatio(c.ink, c.warmSoft)).toBeGreaterThanOrEqual(AA_BODY)
    expect(contrastRatio(c.ink2, c.warmSoft)).toBeGreaterThanOrEqual(AA_BODY)
    expect(contrastRatio(c.onWarm, c.warm)).toBeGreaterThanOrEqual(AA_BODY)
  })

  it('keeps the legacy palette aliases', () => {
    const c = t.colors
    expect(c.accent).toBe(c.brandText)
    expect(c.success).toBe(c.open)
    expect(c.warning).toBe(c.closingSoon)
    expect(c.hairline).toBe(c.separator)
  })

  it('closed is not red', () => {
    expect(t.colors.closed).not.toBe(t.colors.danger)
    expect(t.colors.closed).toBe(t.colors.ink3)
  })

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

  it('toast inverse surface is readable', () => {
    const c = t.colors
    // Light: canvas text on an ink bar; dark: ink text on a surface3 bar.
    const [text, bar] = scheme === 'light' ? [c.canvas, c.ink] : [c.ink, c.surface3]
    expect(contrastRatio(text, bar)).toBeGreaterThanOrEqual(AA_BODY)
    // The success tick on the bar is a glyph (3:1).
    const tick = scheme === 'light' ? THEMES.dark.colors.open : c.open
    expect(contrastRatio(tick, bar)).toBeGreaterThanOrEqual(AA_LARGE)
  })

  it('toggle tick stays visible on the white knob', () => {
    const tick = scheme === 'light' ? t.colors.open : THEMES.light.colors.open
    expect(contrastRatio(tick, t.colors.knob)).toBeGreaterThanOrEqual(AA_LARGE)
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

describe('themes', () => {
  it('maps categories to the approved colorKeys', () => {
    expect(LIGHT.colors.category.PHARMACY.fg).toBe('#0F766E')
    // CLINIC keeps the 'indigo' key but renders berry in Mada.
    expect(LIGHT.colors.category.CLINIC.fg).toBe('#A83E6B')
    expect(DARK.colors.category.CAFE.fg).toBe('#C8A07E')
  })
})

describe('typeScale', () => {
  it('uses the Mada scale (Alexandria display, Plex text)', () => {
    expect(typeScale.body).toMatchObject({ fontSize: 16, lineHeight: 26 })
    expect(typeScale.display).toMatchObject({
      fontSize: 40,
      lineHeight: 52,
      fontFamily: 'Alexandria_800ExtraBold',
    })
    expect(typeScale.heading.fontFamily).toBe('Alexandria_700Bold')
    expect(typeScale.sectionHeading.fontFamily).toBe('Alexandria_500Medium')
    expect(typeScale.headline.fontFamily).toBe('IBMPlexSansArabic_600SemiBold')
    expect(typeScale.micro.fontSize).toBe(12)
  })

  it('keeps the legacy variant names mapped to Mada variants', () => {
    expect(typeScale.largeTitle).toEqual(typeScale.largeHeading)
    expect(typeScale.title1).toEqual(typeScale.heading)
    expect(typeScale.title).toEqual(typeScale.heading)
    expect(typeScale.title2).toEqual(typeScale.sectionHeading)
    expect(typeScale.callout).toEqual(typeScale.bodySmall)
  })

  it('uses tabular figures for numerals', () => {
    expect(typeScale.numeral.fontVariant).toEqual(['tabular-nums'])
    expect(typeScale.numeralLarge.fontVariant).toEqual(['tabular-nums'])
  })

  it('never sets fontWeight (each weight is its own family)', () => {
    for (const v of Object.values(typeScale)) {
      expect(v).not.toHaveProperty('fontWeight')
    }
  })
})

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })
})

describe('EMBER theme (restaurants)', () => {
  const c = EMBER.colors

  it('is a dark theme with the Ember palette and the orange category accent', () => {
    expect(EMBER.scheme).toBe('dark')
    expect(c.canvas).toBe('#0D0816')
    expect(c.brand).toBe('#FA661C')
    expect(c.category.RESTAURANT).toEqual(DARK.colors.category.RESTAURANT)
  })

  it('keeps the legacy aliases and the closed rule', () => {
    expect(c.accent).toBe(c.brandText)
    expect(c.success).toBe(c.open)
    expect(c.warning).toBe(c.closingSoon)
    expect(c.hairline).toBe(c.separator)
    expect(c.closed).toBe(c.ink3)
  })

  it.each(['canvas', 'surface', 'surface2'] as const)('text and status colours meet AA over %s', (ground) => {
    for (const key of ['ink', 'ink2', 'ink3', 'brandText', 'open', 'closingSoon', 'closed', 'danger', 'info'] as const) {
      expect(contrastRatio(c[key], c[ground])).toBeGreaterThanOrEqual(AA_BODY)
    }
  })

  it('onBrand is readable on the brand fill and both gradient ends', () => {
    for (const bg of [c.brand, GLASS.tileTop, GLASS.tileBottom]) {
      expect(contrastRatio(c.onBrand, bg)).toBeGreaterThanOrEqual(AA_BODY)
    }
  })

  it('pairs elevation shadows with an Android elevation', () => {
    for (const level of Object.values(EMBER.elevation)) expect(level.elevation).toBeGreaterThan(0)
  })
})
