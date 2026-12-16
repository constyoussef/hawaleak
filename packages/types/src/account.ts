/** POST /account/password (ADR-062). */
export interface ChangePasswordInput {
  currentPassword: string
  /** 8 to 72 characters, different from the current one. */
  newPassword: string
}

/** Response of POST /account/password: `{ data }`. */
export interface PasswordChanged {
  /** Other sessions that were signed out. This device stays signed in. */
  sessionsRevoked: number
}

/** POST /account/delete (ADR-062). */
export interface DeleteAccountInput {
  password: string
  /** Must be literally `true`: the person chose to delete. */
  confirm: true
}

/** Response of POST /account/delete or POST /rider/auth/delete: `{ data }`. The tokens no longer work. */
export interface AccountDeleted {
  deleted: true
  membershipsRemoved: number
  claimsWithdrawn: number
  transfersCancelled: number
  sessionsRevoked: number
  offersDeclined: number
}

/**
 * Error `code` values of the account routes, in the body
 * `{ statusCode, code, message }`.
 * - 400 `INVALID_PASSWORD`: the password is wrong (never 401).
 * - 400 `PASSWORD_UNCHANGED`: the new password equals the current one.
 * - 403 `INTERNAL_ACCOUNT`: a staff account.
 * - 409 `SOLE_OWNER`: owner of a business that is not archived; the body also
 *   has `businesses: SoleOwnerBusiness[]`.
 * - 409 `ACTIVE_DELIVERY`: rider holds an active delivery task (ADR-063 D1).
 * - 409 `UNSETTLED_BALANCE`: rider has unsettled cash or balance (ADR-063 D2).
 * - 409 `RIDER_ACCOUNT`: legacy code before ADR-063 enabled rider deletion.
 */
export type AccountErrorCode =
  | "INVALID_PASSWORD"
  | "PASSWORD_UNCHANGED"
  | "INTERNAL_ACCOUNT"
  | "SOLE_OWNER"
  | "ACTIVE_DELIVERY"
  | "UNSETTLED_BALANCE"
  | "RIDER_ACCOUNT"

export interface SoleOwnerBusiness {
  id: string
  name: string
  status: "DRAFT" | "ACTIVE" | "SUSPENDED" | "ARCHIVED"
}
