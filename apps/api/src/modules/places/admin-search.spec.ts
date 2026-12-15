import { Prisma } from '@prisma/client'
import { FOLD_FROM, FOLD_TO, foldArabic, placeSearchIdsSql } from './admin-search'
import { normalizeText } from './search'

describe('admin search folding', () => {
  it('unifies the Arabic letter forms like normalizeText', () => {
    for (const [a, b] of [
      ['أحمد', 'احمد'],
      ['إبراهيم', 'ابراهيم'],
      ['آمن', 'امن'],
      ['صيدلية', 'صيدليه'],
      ['مستشفى', 'مستشفي'],
      ['مُؤَسَّسة', 'مؤسسه'],
      ['الـصيدلية', 'الصيدليه'],
    ]) {
      expect(foldArabic(a)).toBe(foldArabic(b))
      // SQL parity: for plain words (no punctuation) the fold is normalizeText's.
      expect(foldArabic(a)).toBe(normalizeText(a).replace(/ؤ/g, 'و').replace(/ئ/g, 'ي'))
    }
  })

  it('maps each source letter to the same target as normalizeText', () => {
    expect(FOLD_FROM).toHaveLength(FOLD_TO.length)
    for (let i = 0; i < FOLD_FROM.length; i++) expect(foldArabic(FOLD_FROM[i])).toBe(normalizeText(FOLD_FROM[i]))
  })

  it('strips diacritics and tatweel, lowercases and trims', () => {
    expect(foldArabic('  كَتـاب ')).toBe('كتاب')
    expect(foldArabic('Café')).toBe('café')
  })

  it('has no SQL for a term that folds to nothing', () => {
    expect(placeSearchIdsSql('  ')).toBeNull()
    expect(placeSearchIdsSql('ًـ')).toBeNull()
  })

  it('binds the term as a parameter, never into the SQL text', () => {
    const evil = `x'); DROP TABLE "Place"; --`
    const q = placeSearchIdsSql(evil) as Prisma.Sql
    expect(q.sql).not.toContain('DROP')
    expect(q.values).toContain(foldArabic(evil))
    expect(q.sql).toContain('translate(')
    expect(q.sql).toContain('"nameAr"')
  })
})
