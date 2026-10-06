'use server'

import { AuthError, CredentialsSignin } from 'next-auth'
import { getLocale } from 'next-intl/server'
import { signIn, signOut } from '@/auth'

export type LoginState = { error?: 'invalid' | 'unavailable' | 'unknown' }

export async function login(
  _: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const locale = await getLocale()
  try {
    // Lands on /{locale}, which redirects by role.
    await signIn('credentials', {
      email: formData.get('email'),
      password: formData.get('password'),
      redirectTo: `/${locale}`,
    })
  } catch (err) {
    if (err instanceof CredentialsSignin) {
      return { error: err.code === 'api_unreachable' ? 'unavailable' : 'invalid' }
    }
    if (err instanceof AuthError) return { error: 'unknown' }
    throw err // NEXT_REDIRECT on success
  }
  return {}
}

export async function logout() {
  const locale = await getLocale()
  await signOut({ redirectTo: `/${locale}/login` })
}
