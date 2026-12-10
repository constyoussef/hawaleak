'use server'

import { AuthError, CredentialsSignin } from 'next-auth'
import { getLocale } from 'next-intl/server'
import { MfaRejected, MfaRequired, signIn, signOut } from '@/auth'
import { loginEnable, loginSetup, type MfaSetupView } from '@/lib/auth/mfa'
import type { MfaFailure } from '@/lib/auth/mfa-errors'
import { getAccessToken } from '@/lib/auth/session'
import { revokeSession } from '@/lib/auth/tokens'

/**
 * The sign-in form's steps (P1.6). `password` first; an account with
 * two-step sign-in goes on to `verify`. While it is required, an ADMIN
 * without it goes to `enroll` (scan, first code), then `backup` (save the
 * codes, then the next code finishes signing in).
 */
export type LoginStep = 'password' | 'verify' | 'enroll' | 'backup'

export type LoginError =
  | 'invalid'
  | 'unavailable'
  | 'unknown'
  | 'codeInvalid'
  | 'codeExpired'
  | 'codeLocked'
  | 'mfaUnavailable'

export type LoginState = {
  step?: LoginStep
  /** The password step's challenge; only good for the code step, for 5 minutes. */
  mfaToken?: string
  setup?: MfaSetupView
  backupCodes?: string[]
  error?: LoginError
}

const CODE_ERRORS: Record<MfaFailure, LoginError> = {
  invalid: 'codeInvalid',
  expired: 'codeExpired',
  locked: 'codeLocked',
  unavailable: 'mfaUnavailable',
  unknown: 'unknown',
}

/** An expired challenge means starting over from the password. */
function codeFailed(prev: LoginState, reason: MfaFailure): LoginState {
  if (reason === 'expired') return { step: 'password', error: 'codeExpired' }
  return { ...prev, error: CODE_ERRORS[reason] }
}

export async function login(prev: LoginState, formData: FormData): Promise<LoginState> {
  const locale = await getLocale()
  const step = (formData.get('step') as LoginStep | null) ?? 'password'
  const code = String(formData.get('code') ?? '').trim()
  const mfaToken = prev.mfaToken

  if (step === 'enroll') {
    if (!mfaToken) return { step: 'password', error: 'codeExpired' }
    const res = await loginEnable(mfaToken, code)
    if (!res.ok) return codeFailed(prev, res.error)
    return { step: 'backup', mfaToken, backupCodes: res.data.backupCodes }
  }

  const codeStep = step === 'verify' || step === 'backup'
  if (codeStep && !mfaToken) return { step: 'password', error: 'codeExpired' }
  try {
    // Lands on /{locale}, which redirects by role.
    await signIn('credentials', {
      ...(codeStep
        ? { mfaToken, code }
        : { email: formData.get('email'), password: formData.get('password') }),
      redirectTo: `/${locale}`,
    })
  } catch (err) {
    if (err instanceof MfaRequired) {
      const { mfa, mfaToken: token } = err.challenge
      if (mfa === 'verify') return { step: 'verify', mfaToken: token }
      const setup = await loginSetup(token)
      if (!setup.ok) return codeFailed({ step: 'password' }, setup.error)
      return { step: 'enroll', mfaToken: token, setup: setup.data }
    }
    if (err instanceof MfaRejected) return codeFailed(prev, err.reason)
    if (err instanceof CredentialsSignin) {
      if (err.code === 'api_unreachable') return { ...prev, step, error: 'unavailable' }
      return { step: 'password', error: 'invalid' }
    }
    if (err instanceof AuthError) return { ...prev, error: 'unknown' }
    throw err // NEXT_REDIRECT on success
  }
  return {}
}

export async function logout() {
  const locale = await getLocale()
  // End the API session too, so the token stops working everywhere.
  const token = await getAccessToken()
  if (token) await revokeSession(token)
  await signOut({ redirectTo: `/${locale}/login` })
}
