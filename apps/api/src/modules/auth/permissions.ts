import { UserRole } from '@prisma/client'

/**
 * Platform permissions (P1.5, ADR-041). Routes ask for a permission with
 * `@Permission(...)`; which roles hold it is decided here, in code, and
 * nowhere else. Business roles have their own map
 * (`business/business-permissions.ts`).
 */
export const PLATFORM_PERMISSIONS = [
  // Staff (ADMIN, DATA_ENTRY): the admin panel and field collection.
  'places.view_internal', // own list, QA lists, stats
  'places.write', // create, edit, verify, hours
  'doctors.write', // create, edit, verify, practices
  'claims.issue', // claim-card codes
  'uploads.presign', // photo uploads (owners too)
  // ADMIN only, and only from the admin app.
  'places.delete',
  'doctors.delete',
  'owners.manage', // a place's owners panel
  'areas.manage',
  'categories.manage',
  'users.manage',
  'changes.review', // change history, revert, acknowledge
  'ops.sentry_test',
  // PLACE_OWNER: the app's owner mode.
  'owner.places',
  'business.access',
] as const

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number]

/** Roles allowed to sign in to the admin panel. */
export const STAFF_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.DATA_ENTRY]

const STAFF: PlatformPermission[] = [
  'places.view_internal',
  'places.write',
  'doctors.write',
  'claims.issue',
  'uploads.presign',
]

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<PlatformPermission>> = {
  [UserRole.ADMIN]: new Set(PLATFORM_PERMISSIONS.filter((p) => p !== 'owner.places' && p !== 'business.access')),
  [UserRole.DATA_ENTRY]: new Set(STAFF),
  [UserRole.PLACE_OWNER]: new Set(['owner.places', 'business.access', 'uploads.presign']),
  [UserRole.USER]: new Set(),
}

/**
 * Permissions that a token signed for the mobile app (`aud: app`) never
 * carries, whatever the role: they need a token from the admin app
 * (`aud: admin`). Field staff use the app only for collection.
 */
export const ADMIN_AUDIENCE_ONLY: ReadonlySet<PlatformPermission> = new Set([
  'places.delete',
  'doctors.delete',
  'owners.manage',
  'areas.manage',
  'categories.manage',
  'users.manage',
  'changes.review',
  'ops.sentry_test',
])

export function roleHas(role: UserRole | undefined, permission: PlatformPermission): boolean {
  return !!role && (ROLE_PERMISSIONS[role]?.has(permission) ?? false)
}

/** Whether a token's `aud` claim names the admin app. */
export function isAdminAudience(aud: string | string[] | undefined): boolean {
  return Array.isArray(aud) ? aud.includes('admin') : aud === 'admin'
}
