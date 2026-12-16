import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { claimText } from '@/i18n/claimText'
import { errorText } from '@/i18n/errorText'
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

const CLAIM_TONE: Record<ClaimStatus, ClaimTone> = {
  PENDING: 'wait',
  UNDER_REVIEW: 'wait',
  MORE_INFO_REQUIRED: 'action',
  APPROVED: 'good',
  REJECTED: 'bad',
  WITHDRAWN: 'muted',
}

/** Each status's label and helper (in the saved language, read on access) and tone. */
export const CLAIM_STATE = Object.fromEntries(
  (Object.keys(CLAIM_TONE) as ClaimStatus[]).map((status) => [
    status,
    {
      tone: CLAIM_TONE[status],
      get label() {
        return claimText().claim[status].label
      },
      get helper() {
        return claimText().claim[status].helper
      },
    },
  ]),
) as Record<ClaimStatus, { readonly label: string; readonly helper: string; readonly tone: ClaimTone }>

/** "12 ديسمبر 2026" / "12 December 2026", Cairo time. */
export function dateLabel(date: Date, locale: LocaleCode = currentLocale()): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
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

/** Arabic facade for tests and older callers (prefer `errorText(locale).generic`). */
export const GENERIC_ERROR = errorText('ar').generic

/** The 409 of POST /businesses carries the places that may be the same one. */
export function duplicateMatchesOf(err: unknown): DuplicateMatch[] | null {
  const { status, res } = parts(err)
  const matches = res?.data?.matches
  return status === 409 && Array.isArray(matches) && matches.length > 0 ? (matches as DuplicateMatch[]) : null
}

/** Sign-up failure: a taken phone, a bad phone or password, the rate limit. */
export function signupError(err: unknown, locale: LocaleCode = currentLocale()): string {
  const t = errorText(locale)
  const { res, status, message } = parts(err)
  if (!res) return t.generic
  switch (status) {
    case 400:
      if (/phone/i.test(message)) return t.phoneInvalid
      return t.signup.weakPassword
    case 404:
      return t.signup.closed
    case 409:
      return t.signup.phoneTaken
    case 429:
      return t.tooMany
    default:
      return t.generic
  }
}

/**
 * A claim, a draft or an answer that the API refused → the Arabic sentence
 * to show. `retry` dates come from the API's own message.
 */
export function claimError(err: unknown, locale: LocaleCode = currentLocale()): string {
  const t = errorText(locale)
  const { res, status, message } = parts(err)
  if (!res) return t.generic
  switch (status) {
    case 400:
      if (/too old|take a new one/i.test(message)) return t.claim.photoOld
      if (/future/i.test(message)) return t.claim.clockWrong
      if (/upload the photo first/i.test(message)) return t.claim.photoNotUploaded
      if (/invalid photo/i.test(message)) return t.claim.photoInvalid
      if (/phone/i.test(message)) return t.phoneInvalid
      if (/category/i.test(message)) return t.claim.pickCategory
      return t.claim.invalid
    case 401:
      return t.sessionEnded
    case 403:
      return t.claim.forbidden
    case 404:
      return t.claim.unavailable
    case 409: {
      if (/open claim/i.test(message)) return t.claim.openClaim
      const retry = /after (\d{4}-\d{2}-\d{2}T[\d:.]+Z)/.exec(message)
      if (/rejected/i.test(message))
        return retry
          ? t.claim.rejectedRetry({ date: dateLabel(new Date(retry[1]), locale) })
          : t.claim.rejected
      if (/already manage/i.test(message)) return t.claim.alreadyOwner
      if (/photo was already used/i.test(message)) return t.claim.photoUsed
      if (/too many claims under review/i.test(message))
        return t.claim.placeBusy
      if (/maximum number of drafts/i.test(message))
        return t.claim.tooManyDrafts
      if (/may already be on/i.test(message)) return t.claim.mayExist
      if (/current state|not waiting/i.test(message)) return t.claim.stateChanged
      if (/already decided/i.test(message)) return t.claim.decided
      return t.claim.conflict
    }
    case 422:
      return t.claim.outsideArea
    case 429:
      return /today|tomorrow/i.test(message)
        ? t.claim.dailyLimit
        : t.tooMany
    default:
      return t.generic
  }
}
