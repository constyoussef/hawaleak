import type { AuthResponse } from './owner'

/** POST /rider/auth/login (P7.0.2): an AuthResponse (aud `delivery`) plus the first-sign-in flag. */
export interface RiderAuthResponse {
  data: AuthResponse['data'] & {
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
export const RIDER_API_VERSION = 2

export type RiderStatusValue = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'DELETED'

export type DeliveryTaskStatusValue =
  | 'CREATED'
  | 'SEARCHING_RIDER'
  | 'ASSIGNED'
  | 'UNASSIGNABLE'
  | 'AT_PICKUP'
  | 'PICKED_UP'
  | 'AT_DROPOFF'
  | 'DELIVERED'
  | 'FAILED'
  | 'RETURNED'
  | 'CANCELLED'
  | 'RELEASED'

/** The status events a rider may send (delivery-platform §4). */
export const RIDER_EVENT_TYPES = [
  'AT_PICKUP',
  'PICKED_UP',
  'AT_DROPOFF',
  'DELIVERED',
  'FAILED',
] as const
export type RiderEventType = (typeof RIDER_EVENT_TYPES)[number]

/** Statuses of a task the rider is still working on. */
export const RIDER_ACTIVE_STATUSES = [
  'ASSIGNED',
  'AT_PICKUP',
  'PICKED_UP',
  'AT_DROPOFF',
] as const
/** Statuses of a finished task (GET /rider/history). */
export const RIDER_FINISHED_STATUSES = [
  'DELIVERED',
  'FAILED',
  'RETURNED',
  'CANCELLED',
  'RELEASED',
] as const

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
  actorKind: 'RIDER' | 'ADMIN' | 'SYSTEM' | 'BUSINESS'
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
  /** The request behind this task (API v2); absent for tasks made before requests existed. */
  request?: RiderTaskRequest
  /**
   * The person to hand the goods to. Only from PICKED_UP until the task is
   * closed, and only for the assigned rider (delivery-plan section 11, rule 4).
   */
  recipient?: { name: string | null; phone: string | null } | null
  /** True while the rider may give the run back (POST /rider/tasks/:id/release): ASSIGNED or AT_PICKUP. */
  canRelease?: boolean
}

/** What the rider needs to know about the request (API v2). Money in integer piasters. */
export interface RiderTaskRequest {
  id: string
  feeGrossPiasters: number
  goodsCashPiasters: number
  cashToCollectPiasters: number
  cargo: { description: string; sizeClass: 'SMALL' | 'MEDIUM' | 'LARGE' }
  dropoffNote: string | null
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

// ---------------------------------------------------------------------------
// Admin side (P7.0.4): riders and test tasks, under /platform (ADMIN, aud admin).
// ---------------------------------------------------------------------------

/** One rider as the admin sees them (GET /platform/riders). */
export interface AdminRiderView {
  /** RiderProfile id. */
  id: string
  displayName: string
  /** Normalised phone, the rider's sign-in. Admin only. */
  phone: string | null
  status: RiderStatusValue
  available: boolean
  availableChangedAt: string | null
  mustChangePassword: boolean
  /** The rider's active task, if any (P7.0 allows at most one). */
  activeTaskId: string | null
  createdAt: string
}

export interface AdminRiderListResponse {
  items: AdminRiderView[]
  total: number
  page: number
  pageSize: number
}

/** POST /platform/riders */
export interface AdminRiderCreateInput {
  phone: string
  displayName: string
}

/**
 * POST /platform/riders and POST /platform/riders/:id/reset-password.
 * `oneTimePassword` is shown ONCE: it is never stored in plain text and
 * cannot be fetched again (reset to get a new one).
 */
export interface AdminRiderCredentialResponse {
  data: { rider: AdminRiderView; oneTimePassword: string }
}

export interface AdminRiderResponse {
  data: AdminRiderView
}

/** POST /platform/riders/:id/suspend */
export interface AdminRiderSuspendInput {
  reason?: string
}

export interface AdminTaskRider {
  id: string
  displayName: string
}

/** One delivery task as the admin sees it. */
export interface AdminTaskView {
  id: string
  source: 'ADMIN' | 'ORDER' | 'BUSINESS'
  status: DeliveryTaskStatusValue
  version: number
  pickup: { id: string; name: string; nameAr: string | null }
  dropoff: { label: string; lat: number; lng: number }
  rider: AdminTaskRider | null
  failReason: string | null
  cancelReason: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminTaskHistoryEntry {
  id: string
  from: DeliveryTaskStatusValue | null
  to: DeliveryTaskStatusValue
  actorKind: 'RIDER' | 'ADMIN' | 'SYSTEM' | 'BUSINESS'
  actorId: string | null
  at: string
  deviceAt: string | null
  note: string | null
  /** A rejected event: stored, never applied. */
  flagged: boolean
}

/** GET /platform/delivery/tasks/:id: the task and its full history (flagged rows included). */
export interface AdminTaskDetail extends AdminTaskView {
  history: AdminTaskHistoryEntry[]
}

export interface AdminTaskListResponse {
  items: AdminTaskView[]
  total: number
  page: number
  pageSize: number
}

export interface AdminTaskResponse {
  data: AdminTaskDetail
}

/** POST /platform/delivery/tasks. No recipient name or phone (roadmap Q5). */
export interface AdminTaskCreateInput {
  pickupPlaceId: string
  dropoffLabel: string
  dropoffLat: number
  dropoffLng: number
}

/** POST /platform/delivery/tasks/:id/assign */
export interface AdminTaskAssignInput {
  riderId: string
}

/** POST /platform/delivery/tasks/:id/cancel */
export interface AdminTaskCancelInput {
  reason: string
}

/** POST /platform/delivery/tasks/:id/returned */
export interface AdminTaskReturnedInput {
  note?: string
}

/** Error `code`s the admin task routes put in a 409 body. */
export type AdminTaskErrorCode =
  | 'TASK_NOT_ASSIGNABLE'
  | 'TASK_CHANGED'
  | 'TASK_FINISHED'
  | 'TASK_NOT_FAILED'
  | 'RIDER_NOT_AVAILABLE'
  | 'RIDER_BUSY'
