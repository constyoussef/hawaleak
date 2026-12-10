/** Ownership transfers (P2.9): /businesses/:id/transfer, /me/transfers, /platform/transfers. */

export type TransferStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'DISPUTED'
  | 'COMPLETED'
  | 'CANCELLED'

/** Error `code`s of the transfer routes (the body is `{ statusCode, error, message, code }`). */
export type TransferErrorCode =
  | 'RECIPIENT_NOT_FOUND' // 422: no such account, or a staff account (same message)
  | 'RECIPIENT_INVALID' // 422: not a valid phone, or the Owner themselves
  | 'TRANSFER_OPEN' // 409: the business already has an open transfer
  | 'TRANSFER_CHANGED' // 409: someone else moved it first; reload
  | 'TRANSFER_CLOSED' // 409: the transfer is final, or not in a state this works from
  | 'OWNER_CHANGED' // 409: the Owner is not the one it was made against
  | 'NO_OWNER' // 409: the business has no Owner (it is claimed, not transferred)
  | 'ALREADY_OWNER' // 409: the claimant is already the Owner

export interface TransferBusiness {
  id: string
  name: string
  nameAr: string | null
}

/** One of my open transfers (GET /me/transfers, and the Owner's routes). */
export interface MyTransfer {
  id: string
  status: TransferStatus
  /** `incoming`: I am the recipient. `outgoing`: I am the Owner handing over. */
  direction: 'incoming' | 'outgoing'
  business: TransferBusiness
  /** The other side's phone, masked; null if their account is gone. */
  otherPartyPhoneMasked: string | null
  previousOwnerStays: boolean
  createdAt: string
  /** Set once accepted. */
  acceptedAt: string | null
  /** When it completes by itself: acceptedAt + the cooling-off. */
  completesAt: string | null
  /** Why it was objected to or opened (a claim on an owned business), if known. */
  reason: string | null
  /** True when the transfer came from a claim on an owned business. */
  fromClaim: boolean
}

/** GET /me/transfers, POST /me/transfers/:id/accept|object */
export interface MyTransfersResponse {
  data: MyTransfer[]
}
export interface MyTransferResponse {
  data: MyTransfer
}

export interface TransferParty {
  id: string
  phoneMasked: string
}

export interface PlatformTransferRow {
  id: string
  status: TransferStatus
  business: TransferBusiness
  /** Null: the platform opened it for an absent Owner, or the account is gone. */
  from: TransferParty | null
  to: TransferParty
  previousOwnerStays: boolean
  claimId: string | null
  createdAt: string
  updatedAt: string
  acceptedAt: string | null
  completesAt: string | null
  reason: string | null
}

/** GET /platform/transfers: open ones by default, oldest first. */
export interface PlatformTransferList {
  data: PlatformTransferRow[]
  /** Pass back as `cursor`; null on the last page. */
  nextCursor: string | null
}

export interface TransferAuditEvent {
  id: string
  at: string
  actorId: string | null
  actorDomain: string
  action: string
  reason: string | null
  before: unknown
  after: unknown
}

export interface PlatformTransferDetail extends PlatformTransferRow {
  decidedBy: { id: string; email: string | null } | null
  /** The claim that opened it, if any: link to the claim review. */
  claim: { id: string; status: string } | null
  /** The business's audit history and this transfer's, newest first, at most 50. */
  history: TransferAuditEvent[]
}

/** GET|POST /platform/transfers[/:id[/decide|cancel]] */
export interface PlatformTransferResponse {
  data: PlatformTransferDetail
}
