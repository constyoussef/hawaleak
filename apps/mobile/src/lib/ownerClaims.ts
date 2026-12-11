import type { ClaimChannel, ClaimStatus } from '@hawaleak/types'

/**
 * Owner claims and drafts (P2.8): shapes the app reads from the claimant
 * routes, the status wording, and the API-error to Arabic-sentence mapping.
 * The app is Arabic-only (ADR-025): every string a user sees is Arabic.
 */

/** GET /claims/mine and the claim actions: what a claimant may see of a claim. */
export interface ClaimSummary {
  id: string
  placeId: string
  placeName: string
  placeNameAr: string | null
  channel: ClaimChannel
  status: ClaimStatus
  /** The officer's question while the status is MORE_INFO_REQUIRED. */
  infoRequest: string | null
  /** Why it was rejected (or `claimant` when withdrawn by the user). */
  reason: string | null
  createdAt: string
  decidedAt: string | null
}

/** GET /businesses/duplicates: a place that may be the one being added. */
export interface DuplicateMatch {
  id: string
  name: string
  nameAr: string | null
  lat: number
  lng: number
  distanceM: number
  businessStatus: string | null
  reason: 'name' | 'phone'
}

/** The photo evidence the API takes for a claim, a draft or an answer. */
export interface EvidencePayload {
  photoKey: string
  photoLat: number
  photoLng: number
  photoAccuracyM: number
  /** ISO. */
  photoTakenAt: string
}

/** After a rejection the same user waits this long for the same business (API: RECLAIM_AFTER_DAYS). */
export const RECLAIM_AFTER_DAYS = 7
const DAY_MS = 86_400_000

export const OPEN_STATUSES: readonly ClaimStatus[] = ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED']
export const isOpenClaim = (status: ClaimStatus) => OPEN_STATUSES.includes(status)

/** When a rejected claim can be filed again (null when it isn't rejected or has no date). */
export function retryAfter(claim: Pick<ClaimSummary, 'status' | 'decidedAt'>): Date | null {
  if (claim.status !== 'REJECTED' || !claim.decidedAt) return null
  return new Date(new Date(claim.decidedAt).getTime() + RECLAIM_AFTER_DAYS * DAY_MS)
}

export type ClaimTone = 'wait' | 'action' | 'good' | 'bad' | 'muted'

export const CLAIM_STATE: Record<ClaimStatus, { label: string; helper: string; tone: ClaimTone }> = {
  PENDING: {
    label: 'في الانتظار',
    helper: 'وصلنا طلبك وهنبدأ مراجعته قريب.',
    tone: 'wait',
  },
  UNDER_REVIEW: {
    label: 'بيتراجع',
    helper: 'فريق حواليك بيراجع طلبك. ممكن نتصل بالرقم المسجل للمكان.',
    tone: 'wait',
  },
  MORE_INFO_REQUIRED: {
    label: 'محتاجين منك معلومة',
    helper: 'رد على سؤال الفريق عشان نكمل المراجعة.',
    tone: 'action',
  },
  APPROVED: {
    label: 'اتقبل',
    helper: 'المكان بقى مربوط بحسابك.',
    tone: 'good',
  },
  REJECTED: {
    label: 'اترفض',
    helper: 'الطلب ده اترفض.',
    tone: 'bad',
  },
  WITHDRAWN: {
    label: 'اتسحب',
    helper: 'انت سحبت الطلب ده.',
    tone: 'muted',
  },
}

/** "12 ديسمبر 2026" in Arabic, Cairo time. */
export function dateLabel(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Cairo',
  }).format(date)
}

/** What the claim list shows as the reason of a decision; a withdrawal's marker is not shown. */
export function reasonText(claim: Pick<ClaimSummary, 'status' | 'reason'>): string | null {
  if (claim.status !== 'REJECTED' || !claim.reason) return null
  return claim.reason
}

type HttpError = {
  response?: { status?: number; data?: { message?: unknown; matches?: unknown } }
} | null

const parts = (err: unknown) => {
  const res = (err as HttpError)?.response
  const raw = res?.data?.message
  const message = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.join(' ') : ''
  return { res, status: res?.status, message }
}

export const GENERIC_ERROR = 'حصلت مشكلة. اتأكد من النت وجرّب تاني.'

/** The 409 of POST /businesses carries the places that may be the same one. */
export function duplicateMatchesOf(err: unknown): DuplicateMatch[] | null {
  const { status, res } = parts(err)
  const matches = res?.data?.matches
  return status === 409 && Array.isArray(matches) && matches.length > 0 ? (matches as DuplicateMatch[]) : null
}

/** Sign-up failure: a taken phone, a bad phone or password, the rate limit. */
export function signupError(err: unknown): string {
  const { res, status, message } = parts(err)
  if (!res) return GENERIC_ERROR
  switch (status) {
    case 400:
      if (/phone/i.test(message)) return 'رقم الموبايل مش صحيح'
      return 'كلمة السر لازم تكون 8 حروف أو أرقام على الأقل.'
    case 404:
      return 'التسجيل مش متاح دلوقتي.'
    case 409:
      return 'الرقم ده متسجل قبل كده. ادخل بحسابك.'
    case 429:
      return 'محاولات كتير. استنى شوية وجرّب تاني.'
    default:
      return GENERIC_ERROR
  }
}

/**
 * A claim, a draft or an answer that the API refused → the Arabic sentence
 * to show. `retry` dates come from the API's own message.
 */
export function claimError(err: unknown): string {
  const { res, status, message } = parts(err)
  if (!res) return GENERIC_ERROR
  switch (status) {
    case 400:
      if (/too old|take a new one/i.test(message)) return 'الصورة قديمة. صوّر تاني دلوقتي.'
      if (/future/i.test(message)) return 'وقت الجهاز مش مظبوط. اظبط الساعة وصوّر تاني.'
      if (/upload the photo first/i.test(message)) return 'الصورة لسه مترفعتش. جرّب تاني.'
      if (/invalid photo/i.test(message)) return 'الصورة مش صالحة. صوّر تاني.'
      if (/phone/i.test(message)) return 'رقم الموبايل مش صحيح'
      if (/category/i.test(message)) return 'اختار نوع المكان تاني.'
      return 'في بيانات مش مظبوطة. راجعها وجرّب تاني.'
    case 401:
      return 'الجلسة انتهت. ادخل بحسابك تاني.'
    case 403:
      return 'الحساب ده مش مسموح له بالطلب ده.'
    case 404:
      return 'الميزة دي أو المكان ده مش متاح دلوقتي.'
    case 409: {
      if (/open claim/i.test(message)) return 'عندك طلب مفتوح على المكان ده. استنى نتيجته أو اسحبه.'
      const retry = /after (\d{4}-\d{2}-\d{2}T[\d:.]+Z)/.exec(message)
      if (/rejected/i.test(message))
        return retry
          ? `طلبك على المكان ده اترفض قبل كده. تقدر تقدّم تاني بعد ${dateLabel(new Date(retry[1]))}.`
          : 'طلبك على المكان ده اترفض قبل كده. استنى كام يوم قبل ما تقدّم تاني.'
      if (/already manage/i.test(message)) return 'انت أصلاً صاحب المكان ده.'
      if (/photo was already used/i.test(message)) return 'الصورة دي اتستخدمت قبل كده. صوّر صورة جديدة.'
      if (/too many claims under review/i.test(message))
        return 'المكان ده عليه طلبات كتير تحت المراجعة دلوقتي. جرّب بعدين.'
      if (/maximum number of drafts/i.test(message))
        return 'عندك أماكن كتير لسه تحت المراجعة. استنى لما حد منهم يتراجع.'
      if (/may already be on/i.test(message)) return 'المكان ده ممكن يكون موجود أصلاً على حواليك.'
      if (/current state|not waiting/i.test(message)) return 'حالة الطلب اتغيرت. حدّث الصفحة وجرّب تاني.'
      if (/already decided/i.test(message)) return 'الطلب ده اتقرر فيه خلاص.'
      return 'حصل تعارض. حدّث الصفحة وجرّب تاني.'
    }
    case 422:
      return 'حواليك لسه مش في المنطقة دي. اختار مكان جوه المناطق اللي بنغطيها.'
    case 429:
      return /today|tomorrow/i.test(message)
        ? 'وصلت للحد اليومي للطلبات. جرّب تاني بكره.'
        : 'محاولات كتير. استنى شوية وجرّب تاني.'
    default:
      return GENERIC_ERROR
  }
}
