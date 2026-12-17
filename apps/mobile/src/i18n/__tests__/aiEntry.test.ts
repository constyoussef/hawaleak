import { aiEntry, aiEntryCatalogue, ar, en } from '../aiEntry'

/** Every leaf path of a catalogue tree. */
function leaves(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix]
  if (typeof node !== 'object' || node === null) return []
  return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const text = (tree: unknown, path: string): string =>
  path.split('.').reduce<unknown>((n, p) => (n as Record<string, unknown>)[p], tree) as string

describe('aiEntry catalogue', () => {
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

  it('binds Arabic by default and English on request', () => {
    expect(aiEntry.search.button).toBe('اسأل حوالَيك')
    expect(aiEntryCatalogue.bind('en').search.button).toBe('Ask Hawaleak')
  })
})
