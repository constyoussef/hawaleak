import type { AxiosInstance } from 'axios'
import type {
  AccountDeleted,
  AccountErrorCode,
  ChangePasswordInput,
  DeleteAccountInput,
  PasswordChanged,
  SoleOwnerBusiness,
} from '@hawaleak/types'

/** POST /account/password: other sessions end, this one stays (ADR-062). */
export async function changePassword(api: AxiosInstance, input: ChangePasswordInput): Promise<PasswordChanged> {
  return (await api.post<{ data: PasswordChanged }>('/account/password', input)).data.data
}

/** POST /account/delete: real deletion. Sign out locally on success (ADR-062). */
export async function deleteAccount(api: AxiosInstance, input: Omit<DeleteAccountInput, 'confirm'>): Promise<AccountDeleted> {
  const body: DeleteAccountInput = { ...input, confirm: true }
  return (await api.post<{ data: AccountDeleted }>('/account/delete', body)).data.data
}

/** POST /rider/auth/delete: rider account deletion (ADR-063). Sign out locally on success. */
export async function deleteRiderAccount(api: AxiosInstance, input: Omit<DeleteAccountInput, 'confirm'>): Promise<AccountDeleted> {
  const body: DeleteAccountInput = { ...input, confirm: true }
  return (await api.post<{ data: AccountDeleted }>('/rider/auth/delete', body)).data.data
}

/** The `code` of an account-route error, or null. */
export function accountErrorCode(error: unknown): AccountErrorCode | null {
  const code = (error as { response?: { data?: { code?: unknown } } })?.response?.data?.code
  return typeof code === 'string' ? (code as AccountErrorCode) : null
}

/** The businesses blocking a deletion (error code `SOLE_OWNER`), or []. */
export function soleOwnerBusinesses(error: unknown): SoleOwnerBusiness[] {
  const list = (error as { response?: { data?: { businesses?: unknown } } })?.response?.data?.businesses
  return Array.isArray(list) ? (list as SoleOwnerBusiness[]) : []
}
