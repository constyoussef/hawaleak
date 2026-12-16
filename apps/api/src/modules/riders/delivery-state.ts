import { DeliveryOfferStatus, DeliveryRequestStatus, DeliveryTaskStatus } from '@prisma/client'

const R = DeliveryRequestStatus

/**
 * The request arrows (delivery-plan 9.1). Every request transition goes
 * through `canMoveRequest`; anything not listed here is refused. COMPLETED,
 * CANCELLED, UNFULFILLED and FAILED_RETURNED are terminal.
 */
export const REQUEST_TRANSITIONS: Record<DeliveryRequestStatus, readonly DeliveryRequestStatus[]> = {
  [R.PENDING]: [R.OFFERING, R.ACTIVE, R.UNFULFILLED, R.CANCELLED],
  [R.OFFERING]: [R.PENDING, R.ACTIVE, R.UNFULFILLED, R.CANCELLED],
  [R.ACTIVE]: [R.PENDING, R.COMPLETED, R.FAILED_RETURNED, R.CANCELLED],
  [R.COMPLETED]: [],
  [R.CANCELLED]: [],
  [R.UNFULFILLED]: [],
  [R.FAILED_RETURNED]: [],
}

export const canMoveRequest = (from: DeliveryRequestStatus, to: DeliveryRequestStatus): boolean =>
  REQUEST_TRANSITIONS[from].includes(to)

export const LIVE_REQUEST_STATUSES: DeliveryRequestStatus[] = [R.PENDING, R.OFFERING, R.ACTIVE]

export const isLiveRequest = (s: DeliveryRequestStatus): boolean => LIVE_REQUEST_STATUSES.includes(s)

const T = DeliveryTaskStatus

/** A task attempt that can still be given back before pickup (rows 13, 14). */
export const PRE_PICKUP_TASK_STATUSES: DeliveryTaskStatus[] = [T.ASSIGNED, T.AT_PICKUP]

/** The task statuses that count as "live" for the one-live-task-per-request index (index 2). */
export const LIVE_TASK_STATUSES: DeliveryTaskStatus[] = [
  T.CREATED,
  T.SEARCHING_RIDER,
  T.ASSIGNED,
  T.UNASSIGNABLE,
  T.AT_PICKUP,
  T.PICKED_UP,
  T.AT_DROPOFF,
]

/** Task statuses in which a rider may see the recipient's data (section 11, rule 4). */
export const RECIPIENT_VISIBLE_TASK_STATUSES: DeliveryTaskStatus[] = [T.PICKED_UP, T.AT_DROPOFF]

export const OPEN_OFFER = DeliveryOfferStatus.OFFERED

/** Offer lifetime (row 2: 45 s, "a setting"): `DELIVERY_OFFER_TTL_SECONDS`, clamped to 10..600. */
export function offerTtlMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.DELIVERY_OFFER_TTL_SECONDS)
  const s = Number.isFinite(n) && n > 0 ? Math.min(600, Math.max(10, Math.round(n))) : 45
  return s * 1000
}
