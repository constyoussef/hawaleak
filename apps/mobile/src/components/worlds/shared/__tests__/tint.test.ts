import { madaColorKeys, type ColorKey } from '@hawaleak/tokens'
import { ACCENT, contrastRatio, THEMES, type SchemeName } from '@/theme'
import { onSolidFor, tintFrom } from '../tint'
import { makeupAccent } from '../../makeup/accent'

const SCHEMES: SchemeName[] = ['light', 'dark']

describe('text on a solid category colour', () => {
  it.each(SCHEMES.flatMap((s) => (Object.keys(madaColorKeys) as ColorKey[]).map((k) => [k, s] as const)))(
    '%s in %s mode reads at >= 4.5:1',
    (key, scheme) => {
      const t = tintFrom(madaColorKeys[key][scheme].fg, scheme)
      expect(contrastRatio(t.onSolid, t.solid)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('the makeup rose reads at >= 4.5:1 in both schemes', () => {
    for (const scheme of SCHEMES) {
      const t = tintFrom(makeupAccent(scheme), scheme)
      expect(t.solid).toBe(ACCENT.pink)
      expect(contrastRatio(t.onSolid, t.solid)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('light-mode violet and blue use the light end, not the near-black brand text', () => {
    expect(onSolidFor(madaColorKeys.violet.light.fg)).toBe(THEMES.light.colors.surface)
    expect(onSolidFor(madaColorKeys.blue.light.fg)).toBe(THEMES.light.colors.surface)
  })
})
