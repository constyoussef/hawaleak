import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { errorText } from '@/i18n/errorText'
import { buildingCodeMessage, errorCode } from '@/lib/buildingLink'

/** Arabic facades for tests and older callers (prefer `saveErrorMessage`). */
export const NETWORK_SAVE_MESSAGE = errorText('ar').save.network
export const PHOTO_UPLOAD_MESSAGE = errorText('ar').save.photo

interface ApiErrorShape {
  message?: unknown
  response?: { status?: number; data?: { message?: unknown } }
}

const MAX_DETAIL = 80

/** The API's message: NestJS sends a string, or an array for validation errors. */
function serverMessage(error: ApiErrorShape): string {
  const m = error.response?.data?.message
  const first = Array.isArray(m) ? m[0] : m
  return typeof first === 'string' ? first.trim() : ''
}

function trimmed(text: string): string {
  return text.length > MAX_DETAIL ? `${text.slice(0, MAX_DETAIL).trimEnd()}…` : text
}

/**
 * Arabic text for a failed save, from the real reason: no response means the
 * network; otherwise the API's status and message. Pure; the draft is kept by
 * the caller.
 */
export function saveErrorMessage(
  error: unknown,
  { draftKept = true }: { draftKept?: boolean } = {},
  locale: LocaleCode = currentLocale(),
): string {
  const t = errorText(locale).save
  const network = draftKept ? t.network : t.failed
  const e = (error ?? {}) as ApiErrorShape
  const status = e.response?.status
  if (status === undefined) {
    return typeof e.message === 'string' && e.message.startsWith('Photo upload')
      ? t.photo
      : network
  }
  const msg = serverMessage(e)
  if (status === 400) {
    if (/outside every area/i.test(msg)) {
      return t.outsideArea
    }
    if (/category is not active/i.test(msg)) return t.categoryInactive
    return msg
      ? t.invalidWith({ detail: trimmed(msg) })
      : t.invalid
  }
  if (status === 401) {
    return draftKept
      ? t.sessionKept
      : t.session
  }
  if (status === 403) return t.forbidden
  if (status === 409) {
    const code = errorCode(error)
    return (code && buildingCodeMessage(code, locale)) || t.duplicate
  }
  if (status >= 500) {
    return draftKept
      ? t.serverKept
      : t.server
  }
  return network
}
