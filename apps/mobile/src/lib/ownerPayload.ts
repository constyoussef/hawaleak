import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { errorText } from '@/i18n/errorText'
import type { OwnerPlaceUpdate } from '@hawaleak/types'
import { latinDigits } from './ownerAuth'

export const OFFERINGS_MAX = 300

/** "٠١٠ 1234 5678" → "01012345678"; keeps a leading +. */
export function cleanPhone(text: string): string {
  const t = latinDigits(text).trim()
  return (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, '')
}

/** Empty is fine (clears it); otherwise 8–15 digits. */
export function phoneProblem(text: string, locale: LocaleCode = currentLocale()): string | null {
  const c = cleanPhone(text)
  if (c === '') return null
  const digits = c.replace('+', '').length
  return digits >= 8 && digits <= 15
    ? null
    : errorText(locale).phoneExample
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

export const LANDMARK_MAX = 120
export const ACCESS_NOTES_MAX = 300

/** How to find the door, as typed (English is optional). */
export interface AccessText {
  landmarkAr: string
  accessNotesAr: string
  landmark: string
  accessNotes: string
}

/** The four access fields as PATCH values: trimmed, cut to the API's limits, blank clears (null). */
export function buildAccessUpdate(a: AccessText): OwnerPlaceUpdate {
  const field = (text: string, max: number) => text.trim().slice(0, max) || null
  return {
    landmarkAr: field(a.landmarkAr, LANDMARK_MAX),
    accessNotesAr: field(a.accessNotesAr, ACCESS_NOTES_MAX),
    landmark: field(a.landmark, LANDMARK_MAX),
    accessNotes: field(a.accessNotes, ACCESS_NOTES_MAX),
  }
}

/** Details screen → PATCH body; empty offerings clears them. Street, building number and the pin are never sent (staff only). */
export function buildDetailsUpdate(
  offerings: string,
  hasDelivery: boolean,
  access?: AccessText,
): OwnerPlaceUpdate {
  return {
    offerings: offerings.trim().slice(0, OFFERINGS_MAX),
    hasDelivery,
    ...(access && buildAccessUpdate(access)),
  }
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
