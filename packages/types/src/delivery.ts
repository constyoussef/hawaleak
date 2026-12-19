// Delivery requests, offers and dispatch (delivery-plan sections 8 to 10, ADR-056).
// Money is always integer piasters (1 EGP = 100). Times are ISO 8601 UTC.

export type DeliveryRequestSourceValue = "ADMIN" | "BUSINESS_MANUAL" | "BUSINESS_ORDER" | "CUSTOMER_REQUEST"

export const DELIVERY_REQUEST_STATUSES = [
  "PENDING",
  "OFFERING",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
  "UNFULFILLED",
  "FAILED_RETURNED",
] as const
export type DeliveryRequestStatusValue = (typeof DELIVERY_REQUEST_STATUSES)[number]

/** Request statuses that still need work (not finished). */
export const DELIVERY_REQUEST_LIVE_STATUSES = ["PENDING", "OFFERING", "ACTIVE"] as const

export type DeliveryOfferStatusValue = "OFFERED" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "WITHDRAWN" | "RELEASED"
export type DeliveryFeePayerValue = "CUSTOMER_CASH" | "BUSINESS"
export type DeliverySizeClassValue = "SMALL" | "MEDIUM" | "LARGE"
export type DeliveryActorKindValue = "RIDER" | "ADMIN" | "SYSTEM" | "BUSINESS"

/** Error `code`s in the body of a 4xx from the delivery request routes. */
export type DeliveryErrorCode =
  | "BRANCH_NOT_ACTIVE"
  | "BUSINESS_NOT_ACTIVE"
  | "BUSINESS_NOT_VERIFIED"
  | "DUPLICATE_REQUEST"
  | "GOODS_CASH_NOT_ALLOWED"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "PHARMACY_NOT_DELIVERABLE"
  | "REQUEST_NOT_OFFERABLE"
  | "REQUEST_NOT_ASSIGNABLE"
  | "REQUEST_NOT_ACTIVE"
  | "REQUEST_FINISHED"
  | "REQUEST_CHANGED"
  | "CANNOT_CANCEL_AFTER_PICKUP"
  | "CANNOT_RELEASE_AFTER_PICKUP"
  | "RIDER_NOT_AVAILABLE"
  | "RIDER_BUSY"
  | "RIDER_EXCLUDED"
  | "OFFER_ALREADY_OPEN"
  | "OFFER_TAKEN"
  | "OFFER_EXPIRED"
  | "OFFER_NOT_OPEN"

export interface DeliveryDropoffInput {
  label: string
  lat: number
  lng: number
  addressText?: string
  note?: string
}

export interface DeliveryRecipientInput {
  name: string
  phone: string
}

export interface DeliveryCargoInput {
  description: string
  sizeClass?: DeliverySizeClassValue
}

/** POST /businesses/:businessId/deliveries (header `Idempotency-Key` required). */
export interface BusinessDeliveryCreateInput {
  placeId: string
  dropoff: DeliveryDropoffInput
  recipient: DeliveryRecipientInput
  cargo: DeliveryCargoInput
  feePayer?: DeliveryFeePayerValue
  /** Needs the shop's cash opt-in (phase 6); until then anything above 0 is 409 GOODS_CASH_NOT_ALLOWED. */
  goodsCashPiasters?: number
}

/** POST /platform/delivery/requests (staff; no business). */
export interface AdminDeliveryCreateInput {
  pickupPlaceId: string
  dropoff: DeliveryDropoffInput
  recipient: DeliveryRecipientInput
  cargo: DeliveryCargoInput
}

/** GET /businesses/:businessId/deliveries/quote */
export interface DeliveryQuote {
  data: {
    feeGrossPiasters: number
    /** Straight-line distance, labelled so (ADR-050). */
    distanceKmStraightLine: number
    pricingRuleId: string | null
  }
}

export interface DeliveryTimelineEntry {
  at: string
  action: string
  from: DeliveryRequestStatusValue | null
  to: DeliveryRequestStatusValue
  actorKind: DeliveryActorKindValue
  note: string | null
}

/** The request as the shop (or staff) sees it. */
export interface DeliveryRequestView {
  id: string
  source: DeliveryRequestSourceValue
  status: DeliveryRequestStatusValue
  version: number
  requesterBusinessId: string | null
  /** The branch that asked (null for staff requests). */
  requesterPlaceId: string | null
  pickup: { placeId: string; label: string; lat: number; lng: number; phone: string | null }
  dropoff: { label: string; lat: number; lng: number; addressText: string | null; note: string | null }
  /** Null once masked. */
  recipient: { name: string | null; phone: string | null } | null
  cargo: { description: string; sizeClass: DeliverySizeClassValue }
  feeGrossPiasters: number
  goodsCashPiasters: number
  cashToCollectPiasters: number
  feePayer: DeliveryFeePayerValue
  pricingRuleId: string | null
  createdAt: string
  cancelledAt: string | null
  cancelReason: string | null
  /** Once a rider holds it: the first name only. No rider phone in the MVP; staff relay. */
  rider: { firstName: string; vehicleType: string | null } | null
  /** Only on the single-request routes. */
  timeline?: DeliveryTimelineEntry[]
}

export interface DeliveryRequestResponse {
  data: DeliveryRequestView
}

export interface DeliveryRequestListResponse {
  items: DeliveryRequestView[]
  total: number
  page: number
  pageSize: number
}

export interface DeliveryOfferView {
  id: string
  riderId: string
  riderName: string
  round: number
  status: DeliveryOfferStatusValue
  offeredAt: string
  expiresAt: string
  respondedAt: string | null
  acceptedBy: "RIDER" | "STAFF_OVERRIDE" | null
}

/** The request as staff see it: the shop view plus who and what is behind it. */
export interface AdminDeliveryRequestView extends Omit<DeliveryRequestView, "rider"> {
  requesterUserId: string
  rider: { id: string; displayName: string } | null
  taskId: string | null
  taskStatus: string | null
  offers?: DeliveryOfferView[]
}

export interface AdminDeliveryRequestResponse {
  data: AdminDeliveryRequestView
}

export interface AdminDeliveryRequestListResponse {
  items: AdminDeliveryRequestView[]
  total: number
  page: number
  pageSize: number
}

/** POST /platform/delivery/requests/:id/offer */
export interface AdminDeliveryOfferInput {
  riderId: string
}

/** POST /platform/delivery/requests/:id/assign (staff override: only after a phone call, with the reason). */
export interface AdminDeliveryAssignInput {
  riderId: string
  reason: string
}

/** POST /platform/delivery/requests/:id/unassign */
export interface AdminDeliveryUnassignInput {
  reason: string
}

/** POST /platform/delivery/requests/:id/reassign */
export interface AdminDeliveryReassignInput {
  riderId: string
  reason: string
}

/** POST .../cancel (shop or staff) */
export interface DeliveryCancelInput {
  reason: string
}

/** One open invitation, as the invited rider sees it. No recipient data. */
export interface RiderOfferView {
  id: string
  requestId: string
  status: DeliveryOfferStatusValue
  offeredAt: string
  expiresAt: string
  pickup: { label: string; lat: number; lng: number; address: string | null }
  dropoff: { label: string; lat: number; lng: number }
  feeGrossPiasters: number
  goodsCashPiasters: number
  cashToCollectPiasters: number
  cargo: { description: string; sizeClass: DeliverySizeClassValue }
}

export interface RiderOfferListResponse {
  items: RiderOfferView[]
}

/** POST /rider/tasks/:id/release */
export interface RiderTaskReleaseInput {
  reason: string
  /** Client-generated id; a retry with the same id is applied once. */
  clientEventId: string
}
