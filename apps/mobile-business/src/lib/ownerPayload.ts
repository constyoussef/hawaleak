import type { LocaleCode } from '@hawaleak/i18n'
import { getBranchText } from '@/i18n/branch'
import type { OwnerPlaceUpdate } from '@hawaleak/types'

/** Arabic-Indic digits (U+0660 to U+0669), written as escapes so no Arabic text lives outside src/i18n. */
const ARABIC_DIGITS = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'

/** Arabic-Indic digits → Latin. */
export const latinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))

export const OFFERINGS_MAX = 300

/** "٠١٠ 1234 5678" → "01012345678"; keeps a leading +. */
export function cleanPhone(text: string): string {
  const t = latinDigits(text).trim()
  return (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, '')
}

/** Empty is fine (clears it); otherwise 8–15 digits. */
export function phoneProblem(text: string, locale?: LocaleCode): string | null {
  const c = cleanPhone(text)
  if (c === '') return null
  const digits = c.replace('+', '').length
  return digits >= 8 && digits <= 15
    ? null
    : getBranchText(locale).save.badPhone
}

/** Contact screen → PATCH body; empty clears the number. */
export function buildContactUpdate(
  phone: string,
  whatsapp: string,
): OwnerPlaceUpdate {
  return {
    phone: cleanPhone(phone) || null,
    whatsapp: cleanPhone(whatsapp) || null,
  }
}

/** Details screen → PATCH body; empty offerings clears them. */
export function buildDetailsUpdate(
  offerings: string,
  hasDelivery: boolean,
): OwnerPlaceUpdate {
  return { offerings: offerings.trim().slice(0, OFFERINGS_MAX), hasDelivery }
}

/** Photos screen → PATCH body with only what was changed (URLs from presign). */
export function buildPhotosUpdate(changed: {
  coverImage?: string
  menuUrl?: string
}): OwnerPlaceUpdate {
  const out: OwnerPlaceUpdate = {}
  if (changed.coverImage) out.coverImage = changed.coverImage
  if (changed.menuUrl) out.menuUrl = changed.menuUrl
  return out
}
