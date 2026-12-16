import type { LocaleCode } from '@hawaleak/i18n'
import { formatText } from '@/i18n/formatText'
import { currentLocale } from '@/i18n/current'

/**
 * Arabic counts with the right noun form: 1 and 2 are words, 3 to 10 take
 * the plural, 11 and up take the singular ("مكان واحد، مكانين، 3 أماكن،
 * 11 مكان"). Zero is the caller's sentence ("لسه مفيش ..."), not a count.
 */
export interface CountForms {
  /** Exactly 1, with "واحد". */
  one: string
  /** Exactly 2, the dual. */
  two: string
  /** 3 to 10, the plural noun alone (the number is put in front). */
  few: string
  /** 11 and up, the singular noun alone. */
  many: string
}

export function arabicCount(n: number, forms: CountForms): string {
  if (n === 1) return forms.one
  if (n === 2) return forms.two
  return `${n} ${n >= 3 && n <= 10 ? forms.few : forms.many}`
}

/** "مكان واحد", "مكانين", "3 أماكن", "11 مكان" / "1 place", "3 places". */
export const placesCount = (n: number, locale: LocaleCode = currentLocale()) =>
  formatText(locale).counts.places({ count: n })

/** "دكتور واحد", "دكتورين", "3 دكاترة", "11 دكتور" / "1 doctor", "3 doctors". */
export const doctorsCount = (n: number, locale: LocaleCode = currentLocale()) =>
  formatText(locale).counts.doctors({ count: n })

/** "صيدليات" -> "الصيدليات": the definite form of a category's plural name (first word takes "ال"). */
export function definite(name: string): string {
  const n = name.trim()
  return n.startsWith('ال') ? n : `ال${n}`
}
