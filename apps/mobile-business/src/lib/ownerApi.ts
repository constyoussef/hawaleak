import { isAxiosError } from 'axios'
import type {
  DoctorListResponse,
  OwnerHoursInput,
  OwnerPlace,
  OwnerPlaceUpdate,
  PracticeInput,
  PublicDoctor,
  StatusOverrideInput,
} from '@hawaleak/types'
import { api } from '@/lib/auth'
import { create } from 'zustand'
import type { LocaleCode } from '@hawaleak/i18n'
import { getBranchText } from '@/i18n/branch'

const enc = encodeURIComponent

export const getBranch = async (id: string) =>
  (await api.get<OwnerPlace>(`/owner/places/${enc(id)}`)).data

export const updateBranch = async (id: string, input: OwnerPlaceUpdate) =>
  (await api.patch<OwnerPlace>(`/owner/places/${enc(id)}`, input)).data

export const setBranchHours = async (id: string, input: OwnerHoursInput) =>
  (await api.put<OwnerPlace>(`/owner/places/${enc(id)}/hours`, input)).data

export const setBranchStatus = async (id: string, input: StatusOverrideInput) =>
  (await api.put<OwnerPlace>(`/owner/places/${enc(id)}/status`, input)).data

export const setBranchPractice = async (
  placeId: string,
  doctorId: string,
  input: PracticeInput,
) =>
  (
    await api.put(
      `/owner/places/${enc(placeId)}/doctors/${enc(doctorId)}`,
      input,
    )
  ).data

export const listClinicDoctors = async (
  placeId: string,
): Promise<PublicDoctor[]> =>
  (
    await api.get<DoctorListResponse>('/doctors', {
      params: { placeId, pageSize: 50 },
    })
  ).data.items

/** Save messages in the active language (catalogue: `src/i18n/branch.ts`). */
export const saveText = (locale?: LocaleCode) => getBranchText(locale).save
/** Arabic copies, kept for tests and existing callers. */
const AR_SAVE = getBranchText('ar').save
export const SAVED_MESSAGE = AR_SAVE.saved
export const SAVE_FAILED_MESSAGE = AR_SAVE.failed
export const ERROR_TEXT = {
  forbidden: AR_SAVE.forbidden,
  notFound: AR_SAVE.notFound,
  invalid: AR_SAVE.invalid,
  upload: AR_SAVE.upload,
} as const

/** A save failure as a clear line; the API's refusal is shown, never hidden. */
export function saveErrorMessage(err: unknown, locale?: LocaleCode): string {
  const t = saveText(locale)
  const status = isAxiosError(err) ? err.response?.status : undefined
  if (status === 403) return t.forbidden
  if (status === 404) return t.notFound
  if (status === 400 || status === 422) return t.invalid
  return t.failed
}

/**
 * Bumped after any successful branch save; the home list watches it and
 * refetches, so it never shows stale open/closed or contact details.
 */
export const useBranchSync = create<{ tick: number; bump: () => void }>(
  (set) => ({
    tick: 0,
    bump: () => set((s) => ({ tick: s.tick + 1 })),
  }),
)
