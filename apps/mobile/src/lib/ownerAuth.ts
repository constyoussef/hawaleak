const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Arabic-Indic digits → Latin. */
export const latinDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))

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

const GENERIC = 'حصلت مشكلة. اتأكد من النت وجرّب تاني.'

/** Owner sign-in / claim failure → the Arabic sentence to show. */
export function ownerAuthError(err: unknown): string {
  const res = (
    err as {
      response?: { status?: number; data?: { message?: unknown } }
    } | null
  )?.response
  if (!res) return GENERIC
  const raw = res.data?.message
  const message =
    typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.join(' ') : ''
  switch (res.status) {
    case 400:
      if (/phone/i.test(message)) return 'رقم الموبايل مش صحيح'
      if (/code/i.test(message))
        return 'الكود ده مش صالح أو انتهى. اطلب كارت جديد من فريق حواليك.'
      return 'في بيانات مش مظبوطة — راجعها وجرّب تاني.'
    case 401:
      return 'الرقم أو كلمة السر غلط'
    case 403:
      return 'الحساب ده مش حساب صاحب مكان'
    case 409:
      if (/already an owner/i.test(message)) return 'انت أصلاً صاحب المكان ده'
      if (/maximum number of owners/i.test(message))
        return 'المكان ده عليه أصحاب كتير — كلم فريق حواليك'
      return 'الرقم اتسجل لسه — ادخل بحسابك وبعدين استخدم الكارت'
    case 429:
      return 'محاولات كتير — استنى دقيقة وجرب تاني'
    default:
      return GENERIC
  }
}
