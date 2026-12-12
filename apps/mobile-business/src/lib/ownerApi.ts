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

export const SAVED_MESSAGE = 'اتحفظ'
export const SAVE_FAILED_MESSAGE = 'الحفظ فشل. اتأكد من النت وجرّب تاني.'
export const ERROR_TEXT = {
  forbidden: 'مالكش صلاحية تعدّل في الفرع ده.',
  notFound: 'الفرع ده مش متاح ليك أو اتشال.',
  invalid: 'البيانات مش مقبولة. راجع اللي كتبته وجرّب تاني.',
  upload: 'الصورة ماترفعتش. اتأكد من النت وجرّب تاني.',
} as const

/** A save failure as a clear Arabic line; the API's refusal is shown, never hidden. */
export function saveErrorMessage(err: unknown): string {
  const status = isAxiosError(err) ? err.response?.status : undefined
  if (status === 403) return ERROR_TEXT.forbidden
  if (status === 404) return ERROR_TEXT.notFound
  if (status === 400 || status === 422) return ERROR_TEXT.invalid
  return SAVE_FAILED_MESSAGE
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
