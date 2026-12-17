import { ai, aiCatalogue, aiKey, aiKeyIn, ar, en } from '../ai'

/** Every leaf path of a catalogue tree. */
const isPlural = (node: unknown): node is Record<string, string> =>
  typeof node === 'object' && node !== null && typeof (node as { other?: unknown }).other === 'string'

function leaves(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string' || isPlural(node)) return [prefix]
  if (typeof node !== 'object' || node === null) return []
  return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
}

const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()
/** The words of a leaf; a plural entry gives all its forms joined, so placeholders compare across forms. */
const text = (tree: unknown, path: string): string => {
  const node = path.split('.').reduce<unknown>((n, p) => (n as Record<string, unknown>)[p], tree)
  return isPlural(node) ? Object.values(node).join(' | ') : (node as string)
}

describe('ai catalogue', () => {
  it('has the same keys and placeholders in ar and en', () => {
    expect(leaves(en).sort()).toEqual(leaves(ar).sort())
    for (const path of leaves(ar)) expect(placeholders(text(en, path))).toEqual(placeholders(text(ar, path)))
  })

  it('counts take the right Arabic form: 1 and 2 are words, 3 to 10 plural, 11 and up singular', () => {
    const found = (count: number) => ai.trace.done.found({ count })
    expect(found(0)).toBe('ملقيتش نتايج')
    expect(found(1)).toBe('لقيت نتيجة واحدة')
    expect(found(2)).toBe('لقيت نتيجتين')
    expect(found(3)).toBe('لقيت 3 نتايج')
    expect(found(10)).toBe('لقيت 10 نتايج')
    expect(found(11)).toBe('لقيت 11 نتيجة')
    expect(found(23)).toBe('لقيت 23 نتيجة')
    expect(found(100)).toBe('لقيت 100 نتيجة')
    expect(ai.trace.chip({ count: 1, seconds: '2.0' })).toContain('خطوة واحدة')
    expect(ai.trace.chip({ count: 2, seconds: '2.0' })).toContain('خطوتين')
    expect(ai.trace.chip({ count: 5, seconds: '2.0' })).toContain('5 خطوات')
    expect(ai.trace.chip({ count: 12, seconds: '2.0' })).toContain('12 خطوة')
  })

  it('counts agree in English too', () => {
    const en = aiCatalogue.bind('en')
    expect(en.trace.done.found({ count: 1 })).toBe('Found 1 result')
    expect(en.trace.done.found({ count: 4 })).toBe('Found 4 results')
    expect(en.trace.chip({ count: 1, seconds: '1.0' })).toContain('1 step ·')
    expect(en.trace.chip({ count: 6, seconds: '1.0' })).toContain('6 steps')
  })

  it('resolves a counted wire key by its count', () => {
    expect(aiKey('ai.trace.done.found', { count: 4 })).toBe('لقيت 4 نتايج')
    expect(aiKey('ai.trace.done.found', { count: 1 })).toBe('لقيت نتيجة واحدة')
  })

  it('has no empty string', () => {
    for (const path of leaves(ar)) {
      expect(text(ar, path).trim()).not.toBe('')
      expect(text(en, path).trim()).not.toBe('')
    }
  })

  it('binds Arabic and fills placeholders', () => {
    expect(ai.status.searching).toBe('بندوّر على أماكن قريبة…')
    expect(ai.distance.about({ km: '1.2' })).toBe('حوالي 1.2 كم (خط مستقيم)')
    expect(aiCatalogue.bind('en').distance.about({ km: '1.2' })).toBe('About 1.2 km (straight line)')
  })

  it('never words an unknown availability as a yes', () => {
    expect(ai.availability.unknown).not.toMatch(/^(موجود|متوفر)/)
    expect(en.availability.unknown).toMatch(/^Not confirmed/)
  })

  it('resolves wire keys, and shows the last segment for an unknown key', () => {
    expect(aiKey('ai.notice.radiusWidened', { radiusKm: 3 })).toBe('وسّعنا البحث لحد 3 كم.')
    expect(aiKey('ai.status.nope')).toBe('nope')
  })

  it('never shows a raw {placeholder}: every string with empty params, in both languages', () => {
    for (const locale of ['ar', 'en'] as const) {
      for (const path of leaves(ar)) {
        const out = aiKeyIn(locale, `ai.${path}`, {})
        expect({ locale, path, out }).toEqual({ locale, path, out: expect.not.stringMatching(/[{}]/) })
        expect(out.trim()).not.toBe('')
      }
    }
  })

  it('a missing param falls back to the variant without the number', () => {
    expect(aiKey('ai.notice.nothingFound')).toBe(ar.notice.nothingFoundPlain)
    expect(aiKey('ai.notice.nothingFound', {})).toBe(ar.notice.nothingFoundPlain)
    expect(aiKeyIn('en', 'ai.notice.radiusWidened')).toBe(en.notice.radiusWidenedPlain)
    expect(aiKey('ai.notice.nothingFound', { radiusKm: 7 })).toBe('دوّرنا لحد 7 كم.')
  })
})
