import type { AuthResponse } from "./owner"

/** POST /rider/auth/login (P7.0.2): an AuthResponse (aud `delivery`) plus the first-sign-in flag. */
export interface RiderAuthResponse {
  data: AuthResponse["data"] & {
    /** True until the rider sets their own password (POST /rider/auth/password). */
    mustChangePassword: boolean
  }
}

/** POST /rider/auth/login */
export interface RiderLoginInput {
  phone: string
  password: string
}

/** POST /rider/auth/password */
export interface RiderPasswordInput {
  currentPassword: string
  newPassword: string
}

// ---------------------------------------------------------------------------
// Rider API v1 (P7.0.3): profile, tasks and status events.
// ---------------------------------------------------------------------------

/**
 * Version of the rider API contract. Bump it on a breaking change to any
 * type below; the rider app is built against one version (delivery-platform §5).
 */
export const RIDER_API_VERSION = 1

export type RiderStatusValue = "PENDING" | "ACTIVE" | "SUSPENDED"

export type DeliveryTaskStatusValue =
  | "CREATED"
  | "SEARCHING_RIDER"
  | "ASSIGNED"
  | "UNASSIGNABLE"
  | "AT_PICKUP"
  | "PICKED_UP"
  | "AT_DROPOFF"
  | "DELIVERED"
  | "FAILED"
  | "RETURNED"
  | "CANCELLED"

/** The status events a rider may send (delivery-platform §4). */
export const RIDER_EVENT_TYPES = ["AT_PICKUP", "PICKED_UP", "AT_DROPOFF", "DELIVERED", "FAILED"] as const
export type RiderEventType = (typeof RIDER_EVENT_TYPES)[number]

/** Statuses of a task the rider is still working on. */
export const RIDER_ACTIVE_STATUSES = ["ASSIGNED", "AT_PICKUP", "PICKED_UP", "AT_DROPOFF"] as const
/** Statuses of a finished task (GET /rider/history). */
export const RIDER_FINISHED_STATUSES = ["DELIVERED", "FAILED", "RETURNED", "CANCELLED"] as const

/** GET /rider/me */
export interface RiderProfileView {
  displayName: string
  status: RiderStatusValue
  available: boolean
  availableChangedAt: string | null
  mustChangePassword: boolean
}

/** PUT /rider/me/availability */
export interface RiderAvailabilityInput {
  available: boolean
}

export interface RiderTaskPickup {
  id: string
  name: string
  nameAr: string | null
  address: string | null
  lat: number
  lng: number
  phone: string | null
}

export interface RiderTaskHistoryEntry {
  from: DeliveryTaskStatusValue | null
  to: DeliveryTaskStatusValue
  actorKind: "RIDER" | "ADMIN" | "SYSTEM"
  /** Server time. */
  at: string
  /** The rider's device clock, for events queued offline. */
  deviceAt: string | null
  note: string | null
  /** A rejected event: stored, never applied. */
  flagged: boolean
}

/** One delivery task as the assigned rider sees it. No customer data in P7.0. */
export interface RiderTaskView {
  id: string
  status: DeliveryTaskStatusValue
  /** Bumped on every status change. */
  version: number
  pickup: RiderTaskPickup
  dropoff: { label: string; lat: number; lng: number }
  failReason: string | null
  cancelReason: string | null
  /** Event types the server accepts next; empty once the task is finished. */
  allowedNext: RiderEventType[]
  createdAt: string
  updatedAt: string
  /** Only on GET /rider/tasks/:id and the events response. */
  history?: RiderTaskHistoryEntry[]
}

/** POST /rider/tasks/:id/events */
export interface RiderTaskEventInput {
  type: RiderEventType
  /** Client-generated id (UUID); a retry with the same id is applied once. */
  clientEventId: string
  /** The device clock when the rider tapped (ISO 8601). */
  deviceAt: string
  /** Required for FAILED. */
  reason?: string
}

/**
 * Response of POST /rider/tasks/:id/events: 200 with the task after the
 * event, or 409 with the server's current state when the event was not
 * applicable (it is stored as flagged). A repeated clientEventId gets the
 * same status code as the first call.
 */
export interface RiderTaskEventResponse {
  data: RiderTaskView
}

/** GET /rider/history?page=&pageSize= (newest first). */
export interface RiderHistoryResponse {
  items: RiderTaskView[]
  total: number
  page: number
  pageSize: number
}
