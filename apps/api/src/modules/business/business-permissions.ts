import { BusinessRole, MembershipStatus } from '@prisma/client'

/**
 * Business permissions (identity-access §3), a fixed map in code. Custom
 * roles are FUTURE.
 */
export type BusinessPermission =
  | 'business.view' // view business and insights
  | 'business.edit' // edit business profile
  | 'branch.edit' // edit branch info, hours, open/closed
  | 'catalog.edit' // edit catalog, prices, offers
  | 'orders.handle' // accept, prepare, hand over
  | 'deliveries.view' // see the branch's delivery requests (ADR-056)
  | 'deliveries.request' // ask for a rider
  | 'deliveries.cancel' // cancel a request before pickup
  | 'branches.add'
  | 'members.manage' // invite or remove members (never the Owner)
  | 'roles.change' // never to or from Owner
  | 'ownership.transfer' // only through the transfer workflow (P2)
  | 'business.archive'
  | 'business.hide' // hide the business from the public, or show it again

const ALL: readonly BusinessPermission[] = [
  'business.view',
  'business.edit',
  'branch.edit',
  'catalog.edit',
  'orders.handle',
  'deliveries.view',
  'deliveries.request',
  'deliveries.cancel',
  'branches.add',
  'members.manage',
  'roles.change',
  'ownership.transfer',
  'business.archive',
  'business.hide',
]

/**
 * Branch Managers' "own branch, roles below own" member management is left
 * out until the Business app needs it (P4): in P1 only Owners and Admins
 * manage members.
 */
export const ROLE_PERMISSIONS: Record<
  BusinessRole,
  ReadonlySet<BusinessPermission>
> = {
  OWNER: new Set(ALL),
  ADMIN: new Set(
    ALL.filter((p) => p !== 'ownership.transfer' && p !== 'business.archive' && p !== 'business.hide'),
  ),
  BRANCH_MANAGER: new Set([
    'business.view',
    'branch.edit',
    'catalog.edit',
    'orders.handle',
    'deliveries.view',
    'deliveries.request',
    'deliveries.cancel',
  ]),
  EDITOR: new Set(['business.view', 'branch.edit', 'catalog.edit', 'deliveries.view']),
  STAFF: new Set(['business.view', 'orders.handle', 'deliveries.view', 'deliveries.request', 'deliveries.cancel']),
  VIEWER: new Set(['business.view', 'deliveries.view']),
}

/** Roles that can be limited to some branches; the others always cover all. */
export const BRANCH_LIMITED_ROLES: ReadonlySet<BusinessRole> = new Set([
  BusinessRole.BRANCH_MANAGER,
  BusinessRole.EDITOR,
  BusinessRole.STAFF,
])

export interface MembershipGrant {
  role: BusinessRole
  status: MembershipStatus
  /** Branch limit; empty = all branches. */
  placeIds: readonly string[]
}

/**
 * The whole rule: an active membership whose role has the permission, and,
 * when a branch is named, a branch limit that includes it (or none).
 */
export function allows(
  m: MembershipGrant,
  permission: BusinessPermission,
  placeId?: string,
): boolean {
  if (m.status !== MembershipStatus.ACTIVE) return false
  if (!ROLE_PERMISSIONS[m.role].has(permission)) return false
  return (
    placeId === undefined ||
    m.placeIds.length === 0 ||
    m.placeIds.includes(placeId)
  )
}
