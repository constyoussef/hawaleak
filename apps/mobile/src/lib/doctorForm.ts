import {
  DoctorTitle,
  type DoctorInput,
  type PlaceHoursRow,
  type PracticeInput,
  type PublicDoctor,
  type Specialty,
} from '@hawaleak/types'
import { fromWeekly, toWeekly, type HoursForm } from './hoursForm'

/** What the staff doctor form holds. */
export interface DoctorFormState {
  name: string
  title: DoctorTitle
  specialty: Specialty | null
  /** Whole EGP, as typed; '' = not recorded. */
  fee: string
  bookingByPhone: boolean
  /** Only when it differs from the clinic's phone. */
  bookingPhone: string
  /** null = no hours entered (never a made-up default). */
  hours: HoursForm | null
}

export const EMPTY_DOCTOR_FORM: DoctorFormState = {
  name: '',
  title: DoctorTitle.DOCTOR,
  specialty: null,
  fee: '',
  bookingByPhone: false,
  bookingPhone: '',
  hours: null,
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** "١٥٠ ج" / "150" → 150; '' → null. */
export function parseFee(text: string): number | null {
  const digits = text
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/\D/g, '')
  return digits === '' ? null : Math.min(Number(digits), 100000)
}

/** The editor holds one interval per day; several sessions a day can't round-trip. */
export function hasMultiSession(rows: PlaceHoursRow[]): boolean {
  const seen = new Set<number>()
  for (const r of rows) {
    if (seen.has(r.weekday)) return true
    seen.add(r.weekday)
  }
  return false
}

const trimmed = (s: string) => s.trim()

/** Fee, booking and hours. Create omits what is empty; edit clears (null). */
export function buildPracticeInput(
  form: DoctorFormState,
  mode: 'create' | 'edit',
): PracticeInput {
  const fee = parseFee(form.fee)
  const phone = trimmed(form.bookingPhone)
  const input: PracticeInput = { bookingByPhone: form.bookingByPhone }
  if (fee !== null) input.fee = fee
  else if (mode === 'edit') input.fee = null
  if (phone) input.bookingPhone = phone
  else if (mode === 'edit') input.bookingPhone = null
  if (form.hours) input.hours = toWeekly(form.hours)
  return input
}

/** POST /doctors body with the clinic's practice. */
export function buildCreateInput(
  placeId: string,
  form: DoctorFormState,
): DoctorInput {
  const name = trimmed(form.name)
  return {
    name,
    nameAr: name,
    title: form.title,
    specialty: form.specialty as Specialty,
    fieldCollected: true,
    practice: { placeId, ...buildPracticeInput(form, 'create') },
  }
}

/** PATCH /doctors/:id body. */
export function buildUpdateInput(form: DoctorFormState) {
  const name = trimmed(form.name)
  return {
    name,
    nameAr: name,
    title: form.title,
    specialty: form.specialty as Specialty,
  }
}

/** Existing doctor + the clinic being edited → form state. */
export function formFromDoctor(
  d: PublicDoctor,
  placeId: string,
): DoctorFormState {
  const p = d.practices.find((x) => x.place.id === placeId)
  return {
    name: d.nameAr || d.name,
    title: d.title,
    specialty: d.specialty,
    fee: p?.fee != null ? String(p.fee) : '',
    bookingByPhone: p?.bookingByPhone ?? false,
    bookingPhone: p?.bookingPhone ?? '',
    hours:
      p && p.hours.length > 0 && !hasMultiSession(p.hours)
        ? fromWeekly(p.hours)
        : null,
  }
}

export const formReady = (f: DoctorFormState) =>
  trimmed(f.name).length > 0 && f.specialty !== null
