import type { AuthResponse } from '@hawaleak/types'
import { api } from './api'

/**
 * Owner sign-up (P2.8): phone and password, no SMS code yet. Everything the
 * sign-up screen does to the API goes through here, so a code step can be
 * added between the screen and this call without touching the screens:
 * `requestPhoneCode(phone)` before it, the code passed along with it.
 */
export async function signUpOwner(phone: string, password: string): Promise<AuthResponse['data']> {
  const { data } = await api.post<AuthResponse>('/auth/owner/signup', { phone: phone.trim(), password })
  return data.data
}

/** Sign in to an owner-mode account (a place owner, or a USER who signed up). */
export async function signInOwner(phone: string, password: string): Promise<AuthResponse['data']> {
  const { data } = await api.post<AuthResponse>('/auth/owner/login', { phone: phone.trim(), password })
  return data.data
}
