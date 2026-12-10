/** Businesses and memberships (P1.4, ADR-038). Mirrors apps/api prisma/schema/business.prisma. */

export type BusinessRole =
  | 'OWNER'
  | 'ADMIN'
  | 'BRANCH_MANAGER'
  | 'EDITOR'
  | 'STAFF'
  | 'VIEWER'
export type BusinessStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'
export type MembershipStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED'

/** A business's place, as members see it in lists. */
export interface BusinessBranch {
  id: string
  name: string
  nameAr: string | null
}

/** GET /businesses/:id */
export interface BusinessDetail {
  id: string
  name: string
  nameAr: string | null
  status: BusinessStatus
  primaryCategoryId: string
  branches: BusinessBranch[]
  /** The caller's own membership. */
  membership: {
    id: string
    role: BusinessRole
    placeIds: string[]
    version: number
  }
}

/** GET /me/businesses: one entry per active membership. */
export interface MyBusiness {
  membershipId: string
  role: BusinessRole
  /** Branch limit; empty = all branches. */
  placeIds: string[]
  version: number
  business: {
    id: string
    name: string
    nameAr: string | null
    status: BusinessStatus
    branches: BusinessBranch[]
  }
}

/** GET /businesses/:id/members (Owner, Admin). */
export interface BusinessMember {
  id: string
  userId: string
  role: BusinessRole
  status: MembershipStatus
  /** Send it back on PATCH; a stale one gives 409. */
  version: number
  /** CARD | INVITE | MIGRATION | ADMIN */
  source: string
  placeIds: string[]
  /** Masked (`+20 10•••••678`) except on the caller's own row. */
  phone: string
  isMe: boolean
  /** ISO */
  joinedAt: string
}

/** PATCH /businesses/:id/members/:membershipId */
export interface UpdateMemberInput {
  version: number
  role?: Exclude<BusinessRole, 'OWNER'>
  placeIds?: string[]
}

/** POST /businesses/:id/invites */
export interface CreateInviteInput {
  role: Exclude<BusinessRole, 'OWNER'>
  placeIds?: string[]
}

/** POST /businesses/:id/invites → the plain code, shown once. */
export interface InviteResponse {
  data: {
    /** `ABCD-2345` */
    code: string
    /** ISO */
    expiresAt: string
    role: BusinessRole
    placeIds: string[]
  }
}
