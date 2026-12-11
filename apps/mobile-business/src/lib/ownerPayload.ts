import type { OwnerPlaceUpdate } from '@hawaleak/types'

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Arabic-Indic digits → Latin. */
export const latinDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))

export const OFFERINGS_MAX = 300

/** "٠١٠ 1234 5678" → "01012345678"; keeps a leading +. */
export function cleanPhone(text: string): string {
  const t = latinDigits(text).trim()
  return (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, '')
}

/** Empty is fine (clears it); otherwise 8–15 digits. */
export function phoneProblem(text: string): string | null {
  const c = cleanPhone(text)
  if (c === '') return null
  const digits = c.replace('+', '').length
  return digits >= 8 && digits <= 15
    ? null
    : 'الرقم مش صحيح — اكتبه زي 01012345678'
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
