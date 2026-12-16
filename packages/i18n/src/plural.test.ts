import { pluralCategory, PLURAL_CATEGORIES, type PluralCategory } from './plural'

describe('Arabic plural rule (CLDR)', () => {
  const table: Array<[number, PluralCategory]> = [
    [0, 'zero'],
    [1, 'one'],
    [2, 'two'],
    [3, 'few'],
    [10, 'few'],
    [11, 'many'],
    [99, 'many'],
    [100, 'other'],
    [101, 'other'],
    [102, 'other'],
    [103, 'few'],
    [110, 'few'],
    [111, 'many'],
    [199, 'many'],
    [200, 'other'],
    [1000, 'other'],
    [1002, 'other'],
    [1003, 'few'],
    [1011, 'many'],
    [2.5, 'other'],
    [-1, 'one'],
  ]
  it.each(table)('%s -> %s', (n, expected) => {
    expect(pluralCategory('ar', n)).toBe(expected)
  })

  it('reaches every one of the six forms', () => {
    const seen = new Set(table.map(([n]) => pluralCategory('ar', n)))
    expect([...seen].sort()).toEqual([...PLURAL_CATEGORIES.ar].sort())
  })
})

describe('English plural rule (CLDR)', () => {
  it.each([
    [0, 'other'],
    [1, 'one'],
    [2, 'other'],
    [1.5, 'other'],
    [100, 'other'],
  ] as Array<[number, PluralCategory]>)('%s -> %s', (n, expected) => {
    expect(pluralCategory('en', n)).toBe(expected)
  })
})

describe('agrees with Intl.PluralRules where Node has it', () => {
  it.each(['ar', 'en'] as const)('%s for 0..300', (locale) => {
    const intl = new Intl.PluralRules(locale)
    for (let n = 0; n <= 300; n++) expect(pluralCategory(locale, n)).toBe(intl.select(n))
  })
})
