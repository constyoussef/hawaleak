import type { PlaceHoursException, PlaceHoursRow, PublicPlace } from "./place"
import type { UserRole } from "./user"

/** Owner's temporary override of the computed open status. */
export enum StatusOverride {
  OPEN = "OPEN",
  CLOSED = "CLOSED",
}

/** The signed-in account, as auth endpoints return it. */
export interface AuthUser {
  id: string
  role: UserRole
  /** Staff only. */
  email: string | null
  /** Place owners only. */
  phone: string | null
}

/** POST /auth/login (staff, email) and POST /auth/owner/login (owner, phone). */
export interface AuthResponse {
  data: { accessToken: string; user: AuthUser }
}

/** POST /auth/owner/login */
export interface OwnerLoginInput {
  phone: string
  password: string
}

/**
 * POST /auth/owner/claim — redeem a claim card. A new phone creates the
 * owner account (password required, 8+ chars); a phone that already
 * belongs to an owner adds this place to that account (password must
 * match). Returns AuthResponse.
 */
export interface ClaimInput {
  code: string
  phone: string
  password: string
}

/** POST /places/:id/claim-code (staff): the plain code is returned once, never stored. */
export interface ClaimCodeResponse {
  data: { code: string; expiresAt: string; placeId: string }
}

/** A place in owner mode (GET /owner/places, /owner/places/:id). */
export type OwnerPlace = PublicPlace & {
  statusOverride: StatusOverride | null
  /** ISO; the override lasts until then. */
  overrideUntil: string | null
  offerings: string | null
  menuUrl: string | null
}

/** PUT /owner/places/:id/status — `null` status clears the override. */
export interface StatusOverrideInput {
  status: StatusOverride | null
  /** Required with a status; at most 24 h ahead. */
  until?: string
}

/** PATCH /owner/places/:id — the only fields an owner may change. */
export interface OwnerPlaceUpdate {
  phone?: string | null
  whatsapp?: string | null
  coverImage?: string | null
  images?: string[]
  menuUrl?: string | null
  offerings?: string | null
  hasDelivery?: boolean
}

/** PUT /owner/places/:id/hours — same shape staff use. */
export interface OwnerHoursInput {
  weekly: PlaceHoursRow[]
  exceptions?: PlaceHoursException[]
}

/** Max co-owners per place (ADR-012). Mirrors MAX_PLACE_OWNERS in apps/api auth.service.ts. */
export const MAX_PLACE_OWNERS = 3

/** GET /places/:id/owners (ADMIN) — the phone is always masked. */
export interface PlaceOwnerSummary {
  userId: string
  /** e.g. "+20 10•••••678" */
  phoneMasked: string
  /** ISO */
  claimedAt: string
}
