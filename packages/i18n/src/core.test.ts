import { createCatalogue, defineLocale, defineSource } from './core'
import { assertParity, parityProblems, pseudoLocalise, sourcePluralProblems } from './testing'

const ar = defineSource({
  title: 'حسابي',
  work: {
    recent: '{n} في آخر 7 أيام',
    results: {
      zero: 'مفيش نتائج',
      one: 'نتيجة واحدة',
      two: 'نتيجتين',
      few: '{count} نتايج',
      many: '{count} نتيجة',
      other: '{count} نتيجة',
    },
    nearby: {
      zero: 'مفيش {kind} قريب',
      one: '{kind} واحد قريب',
      two: '{kind} اتنين قريبين',
      few: '{count} {kind} قريبين',
      many: '{count} {kind} قريب',
      other: '{count} {kind} قريب',
    },
  },
})

const en = defineLocale<typeof ar, 'en'>()({
  title: 'My account',
  work: {
    recent: '{n} in the last 7 days',
    results: { one: 'One result', other: '{count} results' },
    nearby: { one: 'One {kind} nearby', other: '{count} {kind} nearby' },
  },
})

const catalogue = createCatalogue(ar, { en })

describe('t()', () => {
  it('resolves per locale and interpolates', () => {
    const tAr = catalogue.translator('ar')
    const tEn = catalogue.translator('en')
    expect(tAr('title')).toBe('حسابي')
    expect(tEn('title')).toBe('My account')
    expect(tAr('work.recent', { n: 3 })).toBe('3 في آخر 7 أيام')
    expect(tEn('work.recent', { n: '3' })).toBe('3 in the last 7 days')
  })

  it('picks the Arabic plural form for every category', () => {
    const t = catalogue.translator('ar')
    expect(t('work.results', { count: 0 })).toBe('مفيش نتائج')
    expect(t('work.results', { count: 1 })).toBe('نتيجة واحدة')
    expect(t('work.results', { count: 2 })).toBe('نتيجتين')
    expect(t('work.results', { count: 7 })).toBe('7 نتايج')
    expect(t('work.results', { count: 11 })).toBe('11 نتيجة')
    expect(t('work.results', { count: 100 })).toBe('100 نتيجة')
    expect(t('work.nearby', { count: 5, kind: 'صيدلية' })).toBe('5 صيدلية قريبين')
  })

  it('picks English one/other', () => {
    const t = catalogue.translator('en')
    expect(t('work.results', { count: 1 })).toBe('One result')
    expect(t('work.results', { count: 0 })).toBe('0 results')
    expect(t('work.nearby', { count: 2, kind: 'pharmacies' })).toBe('2 pharmacies nearby')
  })

  it('falls back to Arabic, never to the key, and reports the miss', () => {
    const onMissing = jest.fn()
    const partial = createCatalogue(ar, {})
    const t = partial.translator('en', { onMissing })
    expect(t('title')).toBe('حسابي')
    expect(onMissing).toHaveBeenCalledWith(expect.objectContaining({ kind: 'key', locale: 'en', key: 'title' }))
  })

  it('throws in strict mode (tests) for a missing key or param', () => {
    const t = catalogue.translator('en', { strict: true })
    expect(() => (t as unknown as (k: string) => string)('nope')).toThrow(/key "nope"/)
    expect(() => (t as unknown as (k: string) => string)('work.recent')).toThrow(/param/)
  })
})

describe('types (checked by tsc during the test run)', () => {
  it('rejects wrong keys and params', () => {
    const t = catalogue.translator('ar')
    // @ts-expect-error unknown key
    expect(() => t('work.unknown')).not.toThrow()
    // @ts-expect-error missing params
    t('work.recent')
    // @ts-expect-error wrong param name
    t('work.recent', { m: 1 })
    // @ts-expect-error plural needs count
    t('work.results')
    // @ts-expect-error plain string takes no params argument
    t('title', { n: 1 })
    // @ts-expect-error a namespace is not a key
    t('work')
  })

  it('rejects a translation with a missing key, extra key, or different placeholder', () => {
    defineLocale<typeof ar, 'en'>()(
      // @ts-expect-error missing key "work"
      { title: 'x' },
    )
    defineLocale<typeof ar, 'en'>()({
      title: 'x',
      work: {
        // @ts-expect-error placeholder {n} is missing
        recent: 'no placeholder',
        results: { one: 'a', other: 'b' },
        nearby: { one: '{kind}', other: '{count} {kind}' },
      },
    })
    defineLocale<typeof ar, 'en'>()({
      title: 'x',
      // @ts-expect-error extra key
      extra: 'y',
      work: {
        recent: '{n}',
        results: { one: 'a', other: 'b' },
        nearby: { one: '{kind}', other: '{count} {kind}' },
      },
    })
    defineLocale<typeof ar, 'en'>()({
      title: 'x',
      work: {
        recent: '{n}',
        // @ts-expect-error English has no "few" form
        results: { one: 'a', few: 'f', other: 'b' },
        nearby: { one: '{kind}', other: '{count} {kind}' },
      },
    })
  })
})

describe('bind()', () => {
  it('keeps property access for plain strings and turns templates into functions', () => {
    const a = catalogue.bind('ar')
    expect(a.title).toBe('حسابي')
    expect(a.work.recent({ n: '3' })).toBe('3 في آخر 7 أيام')
    expect(a.work.results({ count: 2 })).toBe('نتيجتين')
    expect(catalogue.bind('en').work.results({ count: 2 })).toBe('2 results')
  })
})

describe('parity helpers', () => {
  it('accepts a matching translation and lists every problem otherwise', () => {
    expect(() => assertParity(ar, en, 'en')).not.toThrow()
    expect(sourcePluralProblems(ar)).toEqual([])
    const broken = { title: 'x', work: { recent: 'none', results: { other: 'x' }, extra: 'y' } }
    const problems = parityProblems(ar, broken, 'en')
    expect(problems).toEqual(
      expect.arrayContaining([
        'missing key: work.nearby',
        'extra key: work.extra',
        'placeholders differ: work.recent',
        expect.stringContaining('plural forms of work.results'),
      ]),
    )
    expect(() => assertParity(ar, broken, 'en')).toThrow(/catalogue parity/)
  })

  it('flags an Arabic plural that lacks forms', () => {
    expect(sourcePluralProblems({ n: { one: 'a', other: 'b' } })).toHaveLength(1)
  })

  it('pseudo-localises while keeping placeholders', () => {
    const p = pseudoLocalise(en) as typeof en
    expect(p.work.recent.startsWith('[{n} in')).toBe(true)
    expect(p.work.recent.endsWith(']')).toBe(true)
    expect(p.work.results.other).toContain('{count}')
  })
})
