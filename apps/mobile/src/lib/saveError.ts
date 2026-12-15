import { CODE_MESSAGES, GENERIC_SAVE_ERROR, errorCode } from '@/lib/buildingLink'

export const NETWORK_SAVE_MESSAGE =
  'الحفظ فشل. البيانات محفوظة على الموبايل، جرّب تاني لما النت يرجع.'
export const PHOTO_UPLOAD_MESSAGE = 'الصورة مترفعتش. البيانات محفوظة، جرّب تاني.'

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
): string {
  const network = draftKept ? NETWORK_SAVE_MESSAGE : GENERIC_SAVE_ERROR
  const e = (error ?? {}) as ApiErrorShape
  const status = e.response?.status
  if (status === undefined) {
    return typeof e.message === 'string' && e.message.startsWith('Photo upload')
      ? PHOTO_UPLOAD_MESSAGE
      : network
  }
  const msg = serverMessage(e)
  if (status === 400) {
    if (/outside every area/i.test(msg)) {
      return 'المكان ده برّه مناطق حواليك (فاقوس وغيرها). اتأكد إنك واقف عند المكان، أو كلّم الأدمن يضيفه.'
    }
    if (/category is not active/i.test(msg)) return 'الفئة دي مش متاحة دلوقتي.'
    return msg
      ? `في بيانات مش مظبوطة: ${trimmed(msg)}`
      : 'في بيانات مش مظبوطة. راجعها وجرّب تاني.'
  }
  if (status === 401) {
    return draftKept
      ? 'انتهت الجلسة. سجّل دخول تاني والبيانات هتفضل محفوظة.'
      : 'انتهت الجلسة. سجّل دخول تاني.'
  }
  if (status === 403) return 'حسابك مش مسموح له يعمل كده.'
  if (status === 409) {
    const code = errorCode(error)
    return (code && CODE_MESSAGES[code]) || 'في مكان شبهه متسجّل قبل كده.'
  }
  if (status >= 500) {
    return draftKept
      ? 'في مشكلة في السيرفر. البيانات محفوظة، جرّب كمان شوية.'
      : 'في مشكلة في السيرفر. جرّب كمان شوية.'
  }
  return network
}
