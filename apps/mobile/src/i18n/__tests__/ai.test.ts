import { ai, aiCatalogue, aiKey, ar, en } from '../ai'

/** Every leaf path of a catalogue tree. */
function leaves(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix]
  if (typeof node !== 'object' || node === null) return []
  return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const text = (tree: unknown, path: string): string =>
  path.split('.').reduce<unknown>((n, p) => (n as Record<string, unknown>)[p], tree) as string

describe('ai catalogue', () => {
  it('has the same keys and placeholders in ar and en', () => {
    expect(leaves(en).sort()).toEqual(leaves(ar).sort())
    for (const path of leaves(ar)) expect(placeholders(text(en, path))).toEqual(placeholders(text(ar, path)))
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
})
