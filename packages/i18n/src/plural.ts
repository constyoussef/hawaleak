import type { LocaleCode } from './locales'

/** CLDR plural categories. */
export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'

/** The categories each locale uses (CLDR). A plural entry must have exactly these. */
export const PLURAL_CATEGORIES: { readonly [C in LocaleCode]: readonly PluralCategory[] } = {
  ar: ['zero', 'one', 'two', 'few', 'many', 'other'],
  en: ['one', 'other'],
}

export const ALL_PLURAL_CATEGORIES: readonly PluralCategory[] = [
  'zero',
  'one',
  'two',
  'few',
  'many',
  'other',
]

/** CLDR cardinal rule for Arabic. Fractions are always "other". */
function arabic(n: number): PluralCategory {
  if (!Number.isInteger(n)) return 'other'
  if (n === 0) return 'zero'
  if (n === 1) return 'one'
  if (n === 2) return 'two'
  const mod100 = n % 100
  if (mod100 >= 3 && mod100 <= 10) return 'few'
  if (mod100 >= 11 && mod100 <= 99) return 'many'
  return 'other'
}

/** CLDR cardinal rule for English: "one" is exactly 1. */
function english(n: number): PluralCategory {
  return n === 1 ? 'one' : 'other'
}

const RULES: { readonly [C in LocaleCode]: (n: number) => PluralCategory } = {
  ar: arabic,
  en: english,
}

/**
 * Deterministic plural category, no `Intl.PluralRules` (Hermes coverage is
 * partial). The sign is ignored, as in CLDR.
 */
export function pluralCategory(locale: LocaleCode, count: number): PluralCategory {
  return RULES[locale](Math.abs(count))
}
