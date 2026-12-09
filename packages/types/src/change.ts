/** The place change log (M1.4, ADR-022). */
export type ChangeSource = "OWNER" | "STAFF" | "COLLECTOR" | "SYSTEM"

export interface ChangeUser {
  id: string
  email: string | null
  phone: string | null
  role: string
}

/**
 * One changed field. `field` is a Place column, `attributes.<key>`,
 * `hours` ({ weekly, exceptions }), `practice:<doctorId>` or `created`.
 */
export interface PlaceChange {
  id: string
  placeId: string
  actorId: string | null
  actorRole: string | null
  source: ChangeSource
  field: string
  oldValue: unknown
  newValue: unknown
  createdAt: string
  revertedAt: string | null
  revertedById: string | null
  needsReview: boolean
  reviewedAt: string | null
  reviewedById: string | null
  /** False once reverted, and for fields a revert can't restore. */
  revertible: boolean
  actor?: ChangeUser | null
  revertedBy?: ChangeUser | null
  reviewedBy?: ChangeUser | null
  /** GET /changes only. */
  place?: { id: string; name: string; nameAr: string | null; phone: string | null; whatsapp: string | null }
}

/** GET /places/:id/changes */
export interface PlaceChangeHistory {
  items: PlaceChange[]
}

/** GET /changes */
export interface PlaceChangeList {
  items: PlaceChange[]
  total: number
  page: number
  pageSize: number
}
