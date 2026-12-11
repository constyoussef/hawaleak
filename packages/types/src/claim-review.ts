/** The admin review queue for claims and drafts (P2.7): GET/POST /platform/claims. */
import type {
  BusinessStatus,
  ClaimChannel,
  ClaimStatus,
  VerificationStatus,
} from './business'

export type ClaimPhoneCheck = 'NOT_DONE' | 'CONFIRMED' | 'NO_ANSWER' | 'DENIED'
/** `draft` = the claim belongs to a DRAFT business (an owner-created place). */
export type ClaimReviewKind = 'claim' | 'draft'
export type ClaimWarning = 'gps-far' | 'exif-far' | 'exif-missing' | 'disagree'

export interface ClaimReviewRow {
  id: string
  kind: ClaimReviewKind
  status: ClaimStatus
  channel: ClaimChannel
  createdAt: string
  phoneCheck: ClaimPhoneCheck
  business: {
    id: string
    name: string
    nameAr: string | null
    status: BusinessStatus
    verification: VerificationStatus
  }
  /** The claimed branch, or the draft's branch. */
  place: { id: string; name: string; nameAr: string | null }
  claimant: { id: string; phoneMasked: string }
  /** Metres from the app-reported photo position to the branch; null without a photo. */
  distanceM: number | null
  /** Empty for a card claim (no photo). */
  warnings: ClaimWarning[]
}

/** GET /platform/claims */
export interface ClaimReviewList {
  data: ClaimReviewRow[]
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: string | null
}

/** GET /platform/claims/counts */
export interface ClaimReviewCounts {
  data: { claims: number; drafts: number }
}

export interface ClaimReviewAuditEvent {
  id: string
  at: string
  actorId: string | null
  actorDomain: string
  action: string
  reason: string | null
  before: unknown
  after: unknown
}

export interface ClaimReviewDetail extends ClaimReviewRow {
  updatedAt: string
  business: ClaimReviewRow['business'] & {
    /** Informational: the review actions are guarded by claim status, not by version. */
    version: number
  }
  place: ClaimReviewRow['place'] & {
    lat: number
    lng: number
    /** The place's listed phone in full: public data the officer calls. */
    phone: string | null
    area: { id: string; name: string; nameAr: string; status: string }
  }
  evidence: {
    /** True while the photo exists; fetch the URL from GET /platform/claims/:id/evidence. */
    hasPhoto: boolean
    /** The photo was deleted by the 90-day retention job. */
    deleted: boolean
    takenAt: string | null
    accuracyM: number | null
    photo: { lat: number; lng: number } | null
    exif: { lat: number; lng: number } | null
    gpsM: number | null
    exifM: number | null
    disagreeM: number | null
    warnings: ClaimWarning[]
  }
  /** The claimant's message (the officer's notes are appended to it). */
  note: string | null
  infoRequest: string | null
  reason: string | null
  decidedAt: string | null
  decidedBy: { id: string; email: string | null } | null
  /** The disputed transfer this approval opened on an owned business (P2.9), if any. */
  transferId: string | null
  otherOpenClaims: {
    id: string
    status: ClaimStatus
    createdAt: string
    claimant: { id: string; phoneMasked: string }
  }[]
  /** Drafts only: places the creator said were not the same (else empty). */
  dismissedMatches: {
    id: string
    name: string
    nameAr: string | null
    lat: number
    lng: number
  }[]
  /** The business's audit events, newest first, at most 50. */
  history: ClaimReviewAuditEvent[]
}

/** Every action answers with the refreshed detail. */
export interface ClaimReviewDetailResponse {
  data: ClaimReviewDetail
}

export interface MoreInfoBody {
  text: string
}
export interface PhoneCheckBody {
  result: 'CONFIRMED' | 'NO_ANSWER' | 'DENIED'
  note?: string
}
export interface ApproveClaimBody {
  note?: string
}
export interface RejectClaimBody {
  reason: string
  duplicateOfPlaceId?: string
}
