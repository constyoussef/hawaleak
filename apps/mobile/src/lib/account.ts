import axios from 'axios'
import type {
  AccountDeleted,
  AccountErrorCode,
  ChangePasswordInput,
  DeleteAccountInput,
  PasswordChanged,
  SoleOwnerBusiness,
} from '@hawaleak/types'
import { api } from '@/lib/api'

export interface ExtractedAccountError {
  status?: number
  code?: AccountErrorCode | string
  businesses?: SoleOwnerBusiness[]
}

/** POST /account/password (ADR-062). Keeps this device signed in; revokes other sessions. */
export async function changePassword(
  input: ChangePasswordInput,
): Promise<PasswordChanged> {
  const res = await api.post<{ data: PasswordChanged }>('/account/password', input)
  return res.data.data
}

/** POST /account/delete (ADR-062 / ADR-063). Immediate, irreversible deletion. */
export async function deleteAccount(password: string): Promise<AccountDeleted> {
  const body: DeleteAccountInput = { password, confirm: true }
  const res = await api.post<{ data: AccountDeleted }>('/account/delete', body)
  return res.data.data
}

/** Extract status, coded error `code`, and optional `businesses` from an Axios failure. */
export function extractAccountError(err: unknown): ExtractedAccountError {
  if (!axios.isAxiosError(err)) {
    const maybe = err as {
      response?: {
        status?: number
        data?: { code?: string; businesses?: SoleOwnerBusiness[] }
      }
    } | null
    if (!maybe?.response) return {}
    return {
      status: maybe.response.status,
      code: maybe.response.data?.code,
      businesses: maybe.response.data?.businesses,
    }
  }
  const data = err.response?.data as
    | { code?: string; businesses?: SoleOwnerBusiness[] }
    | undefined
  return {
    status: err.response?.status,
    code: data?.code,
    businesses: data?.businesses,
  }
}
