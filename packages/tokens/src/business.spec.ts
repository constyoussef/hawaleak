import { businessPalettes, contrastRatio, type BusinessPaletteTokens, type SchemeName } from './index'

const AA = 4.5
const SCHEMES: SchemeName[] = ['light', 'dark']
const TEXT_KEYS: (keyof BusinessPaletteTokens)[] = [
  'ink',
  'ink2',
  'ink3',
  'brandText',
  'open',
  'closingSoon',
  'closed',
  'danger',
  'info',
  'liveText',
  'goldText',
]

describe.each(SCHEMES)('Business %s palette contrast (WCAG AA)', (scheme) => {
  const p = businessPalettes[scheme]
  const grounds: (keyof BusinessPaletteTokens)[] = ['canvas', 'surface', 'surface2']

  describe.each(grounds)('on %s', (ground) => {
    it.each(TEXT_KEYS)('%s >= 4.5:1', (key) => {
      expect(contrastRatio(p[key], p[ground])).toBeGreaterThanOrEqual(AA)
    })
  })

  it('onBrand on brand >= 4.5:1', () => {
    expect(contrastRatio(p.onBrand, p.brand)).toBeGreaterThanOrEqual(AA)
  })
  it('onLive on live and onGold on gold >= 4.5:1', () => {
    expect(contrastRatio(p.onLive, p.live)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(p.onGold, p.gold)).toBeGreaterThanOrEqual(AA)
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
    ['goldText', 'goldSoft'],
  ] as const)('%s on %s >= 4.5:1', (fg, bg) => {
    expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(AA)
  })
  it('the sign carries lit and dim names at >= 4.5:1', () => {
    expect(contrastRatio(p.signLit, p.sign)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(p.signDim, p.sign)).toBeGreaterThanOrEqual(AA)
  })
  it('onSign reads on the sign', () => {
    expect(contrastRatio(p.onSign, p.sign)).toBeGreaterThanOrEqual(7)
  })
  it('closed equals ink3', () => {
    expect(p.closed).toBe(p.ink3)
  })
  it('the action colour is the logo blue', () => {
    expect(p.brand).toBe('#1A5EE6')
  })
  it('open text is the live cyan family, gold is never the open colour', () => {
    expect(p.open).toBe(p.liveText)
    expect(p.open).not.toBe(p.goldText)
  })
  it('has the shop-front depth tokens (alpha colours, panels)', () => {
    for (const k of ['panel', 'panelBorder', 'glowLive', 'glowBlue', 'highlight', 'shade'] as const) {
      expect(p[k]).toBeTruthy()
    }
    expect(p.panelBorder).not.toBe(p.panel)
  })
})
