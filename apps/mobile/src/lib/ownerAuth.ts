import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { errorText } from '@/i18n/errorText'

/** Arabic-Indic digits → Latin. */
export const latinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))

/** Claim codes are 8 characters printed as ABCD-2345. */
export const CLAIM_CODE_LENGTH = 8

/**
 * What the code field shows while typing: uppercase, no spaces or dashes
 * (typed or pasted), at most 8 characters, dash after the fourth. The dash
 * is cosmetic — the API accepts the code with or without it.
 */
export function normalizeClaimCodeInput(text: string): string {
  const code = latinDigits(text)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CLAIM_CODE_LENGTH)
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

export const claimCodeComplete = (text: string) =>
  normalizeClaimCodeInput(text).replace('-', '').length === CLAIM_CODE_LENGTH

export const MIN_PASSWORD = 8

/** Owner sign-in / claim failure → the Arabic sentence to show. */
export function ownerAuthError(err: unknown, locale: LocaleCode = currentLocale()): string {
  const t = errorText(locale)
  const res = (
    err as {
      response?: { status?: number; data?: { message?: unknown } }
    } | null
  )?.response
  if (!res) return t.generic
  const raw = res.data?.message
  const message =
    typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.join(' ') : ''
  switch (res.status) {
    case 400:
      if (/phone/i.test(message)) return t.phoneInvalid
      if (/code/i.test(message))
        return t.ownerAuth.badCode
      return t.ownerAuth.invalid
    case 401:
      return t.ownerAuth.wrongCredentials
    case 403:
      return t.ownerAuth.notOwner
    case 409:
      if (/already an owner/i.test(message)) return t.ownerAuth.alreadyOwner
      if (/maximum number of owners/i.test(message))
        return t.ownerAuth.tooManyOwners
      return t.ownerAuth.phoneTaken
    case 429:
      return t.ownerAuth.tooMany
    default:
      return t.generic
  }
}
