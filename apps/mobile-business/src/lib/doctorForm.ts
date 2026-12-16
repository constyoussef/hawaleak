import type { PlaceHoursRow, PracticeInput, PublicDoctor } from '@hawaleak/types'

/** What the doctor fee and booking form holds. */
export interface PracticeFormState {
  /** Whole EGP, as typed; '' = not recorded. */
  fee: string
  bookingByPhone: boolean
  /** Only when it differs from the clinic's phone. */
  bookingPhone: string
}

/** Arabic-Indic digits (U+0660 to U+0669), written as escapes so no Arabic text lives outside src/i18n. */
const ARABIC_DIGITS = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'

/** "١٥٠ ج" / "150" → 150; '' → null. */
export function parseFee(text: string): number | null {
  const digits = text
    .replace(/[\u0660-\u0669]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/\D/g, '')
  return digits === '' ? null : Math.min(Number(digits), 100000)
}

/** The weekly editor holds one interval a day; several sessions can't round-trip. */
export function hasMultiSession(rows: PlaceHoursRow[]): boolean {
  const seen = new Set<number>()
  for (const r of rows) {
    if (seen.has(r.weekday)) return true
    seen.add(r.weekday)
  }
  return false
}

/**
 * PUT /owner/places/:id/doctors/:doctorId body, as owner mode sends it on
 * edit: an empty fee or booking number clears it (null). Hours are left out
 * on purpose, so the API keeps the doctor's current hours.
 */
export function buildPracticeInput(form: PracticeFormState): PracticeInput {
  const fee = parseFee(form.fee)
  const phone = form.bookingPhone.trim()
  return {
    bookingByPhone: form.bookingByPhone,
    fee: fee !== null ? fee : null,
    bookingPhone: phone ? phone : null,
  }
}

/** A doctor's current practice at this clinic → form state. */
export function formFromDoctor(d: PublicDoctor, placeId: string): PracticeFormState {
  const p = d.practices.find((x) => x.place.id === placeId)
  return {
    fee: p?.fee != null ? String(p.fee) : '',
    bookingByPhone: p?.bookingByPhone ?? false,
    bookingPhone: p?.bookingPhone ?? '',
  }
}
