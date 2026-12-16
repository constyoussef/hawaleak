/** Businesses and memberships (P1.4, ADR-038). Mirrors apps/api prisma/schema/business.prisma. */

export type BusinessRole =
  | 'OWNER'
  | 'ADMIN'
  | 'BRANCH_MANAGER'
  | 'EDITOR'
  | 'STAFF'
  | 'VIEWER'
export type BusinessStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'
export type VerificationStatus =
  | 'UNVERIFIED'
  | 'PENDING'
  | 'VERIFIED'
  | 'REJECTED'
export type ClaimChannel = 'CARD' | 'ONLINE'
export type ClaimStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'MORE_INFO_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN'
export type BranchStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'TEMPORARILY_CLOSED'
  | 'INACTIVE'
export type MembershipStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED'

/** A business's place, as members see it in lists. */
export interface BusinessBranch {
  id: string
  name: string
  nameAr: string | null
  branchStatus: BranchStatus
  /** ISO; when a TEMPORARILY_CLOSED branch is expected back. */
  reopensAt: string | null
}

/** GET /businesses/:id */
export interface BusinessDetail {
  id: string
  name: string
  nameAr: string | null
  status: BusinessStatus
  verification: VerificationStatus
  /** ISO; set while hidden from the public. */
  hiddenAt: string | null
  /** Who hid it: `owner` or `platform`. */
  hiddenBy: string | null
  /** Send it back as `version` on hide, archive and the like; a stale one gives 409. */
  businessVersion: number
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
    verification: VerificationStatus
    hiddenAt: string | null
    hiddenBy: string | null
    /** The business's version (`version` above is the membership's). */
    businessVersion: number
    /** Slug of the business's primary category, so apps need not guess it. */
    categorySlug: string
    branches: BusinessBranch[]
  }
}

/** The platform's view of a business (GET /platform/businesses/:id and its actions). */
export interface PlatformBusinessDetail {
  id: string
  name: string
  nameAr: string | null
  status: BusinessStatus
  verification: VerificationStatus
  verifiedAt: string | null
  hiddenAt: string | null
  hiddenBy: string | null
  suspendedFrom: BusinessStatus | null
  archivedAt: string | null
  version: number
  branches: (BusinessBranch & { areaId: string })[]
  owner: {
    userId: string
    phoneMasked: string
    email: string | null
  } | null
  memberCount: number
  /** Latest claim requests, newest first, at most 20. */
  claims: {
    id: string
    channel: ClaimChannel
    status: ClaimStatus
    placeId: string
    claimant: { userId: string; phoneMasked: string }
    createdAt: string
    decidedAt: string | null
    reason: string | null
  }[]
  /** Newest first, at most 20. */
  audit: {
    id: string
    at: string
    actorId: string | null
    actorDomain: string
    action: string
    reason: string | null
    before: unknown
    after: unknown
  }[]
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
