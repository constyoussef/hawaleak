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
  'buildings.write', // buildings, entrances, floors, units (ADR-052)
  'doctors.write', // create, edit, verify, practices
  'claims.issue', // claim-card codes
  'uploads.presign', // photo uploads (owners too)
  // ADMIN only, and only from the admin app.
  'places.delete',
  'buildings.archive', // archive and restore a building
  'doctors.delete',
  'owners.manage', // a place's owners panel
  'areas.manage',
  'categories.manage',
  'users.manage',
  'changes.review', // change history, revert, acknowledge
  'usage.view', // usage analytics summary (ADR-049)
  'plan.manage', // create, edit and delete plan checklist items
  'ops.sentry_test',
  'account.mfa', // own two-step sign-in (P1.6)
  // The platform's own 'business.suspend' / 'business.archive' are separate
  // from the business roles' map of the same names (business-permissions.ts).
  'business.suspend', // suspend, lift, hide or unhide a business (P2.2)
  'business.archive', // platform archive and restore of a business (P2.2)
  'claims.review', // claim evidence (P2.4) and the review queue (P2.7)
  'business.review', // reserved for a Verification Officer role (D2); ADMIN only
  'transfers.decide', // open, decide and cancel ownership transfers (P2.9)
  'riders.manage', // create, activate, suspend and reset delivery riders (P7.0.4)
  'delivery.manage', // create, assign, cancel and close delivery tasks (P7.0.4)
  'delivery.dispatch', // delivery requests: create, offer, assign, unassign, reassign (ADR-056)
  'delivery.cancel', // cancel a delivery request at any time, with a reason (ADR-056)
  'location.review', // location evidence: accept, reject, dispute, history (BL2a, ADR-053)
  'corrections.review', // public correction reports (BL2, ADR-017); ADMIN only for now
  // Claimants: the app's online claim flow (P2.5). Staff never claim.
  'claims.submit',
  // Owner-created drafts: any signed-in app user (P2.6). Staff never create.
  'business.create_draft',
  // Ownership transfers: the recipient (or Owner) answers from the app (P2.9). Staff never own.
  'transfers.respond',
  // The signed-in list of one's own businesses, drafts included (business plan M2):
  // a plain USER who is still registering a shop needs it too.
  'business.mine',
  // PLACE_OWNER: the app's owner mode.
  'owner.places',
  'business.access',
  // Own phone-and-password account: change password, delete (ADR-062). Never staff.
  'account.manage',
  // The AI assistant (hawaleak-ai): consumer app only (the route also checks aud=app). Never staff, never admin-audience-only.
  'ai.use',
] as const

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number]

/** Roles allowed to sign in to the admin panel. */
export const STAFF_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.DATA_ENTRY]

const STAFF: PlatformPermission[] = [
  'places.view_internal',
  'places.write',
  'buildings.write',
  'doctors.write',
  'claims.issue',
  'uploads.presign',
]

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<PlatformPermission>> = {
  [UserRole.ADMIN]: new Set(
    PLATFORM_PERMISSIONS.filter((p) => p !== 'owner.places' && p !== 'business.access' && p !== 'claims.submit' && p !== 'business.create_draft' && p !== 'transfers.respond' && p !== 'business.mine' && p !== 'account.manage' && p !== 'ai.use'),
  ),
  [UserRole.DATA_ENTRY]: new Set(STAFF),
  [UserRole.PLACE_OWNER]: new Set(['owner.places', 'business.access', 'uploads.presign', 'claims.submit', 'business.create_draft', 'transfers.respond', 'business.mine', 'account.manage', 'ai.use']),
  [UserRole.USER]: new Set(['claims.submit', 'business.create_draft', 'transfers.respond', 'business.mine', 'account.manage', 'ai.use']),
}

/**
 * Permissions that a token signed for the mobile app (`aud: app`) never
 * carries, whatever the role: they need a token from the admin app
 * (`aud: admin`). Field staff use the app only for collection.
 */
export const ADMIN_AUDIENCE_ONLY: ReadonlySet<PlatformPermission> = new Set([
  'places.delete',
  'buildings.archive',
  'doctors.delete',
  'owners.manage',
  'areas.manage',
  'categories.manage',
  'users.manage',
  'changes.review',
  'usage.view',
  'plan.manage',
  'ops.sentry_test',
  'account.mfa',
  'business.suspend',
  'business.archive',
  'claims.review',
  'business.review',
  'transfers.decide',
  'riders.manage',
  'delivery.manage',
  'delivery.dispatch',
  'delivery.cancel',
  'location.review',
  'corrections.review',
])

export function roleHas(role: UserRole | undefined, permission: PlatformPermission): boolean {
  return !!role && (ROLE_PERMISSIONS[role]?.has(permission) ?? false)
}

/** Whether a token's `aud` claim names the admin app. */
export function isAdminAudience(aud: string | string[] | undefined): boolean {
  return Array.isArray(aud) ? aud.includes('admin') : aud === 'admin'
}

/**
 * Whether a token's `aud` claim names the delivery (rider) app (P7.0.2).
 * A delivery token reaches only `/rider/*`: no platform permission admits it.
 */
export function isDeliveryAudience(aud: string | string[] | undefined): boolean {
  return Array.isArray(aud) ? aud.includes('delivery') : aud === 'delivery'
}

/**
 * `MFA_REQUIRED=on` (P1.6 rollout): admin-app permissions also need a
 * session that passed the second factor (`amr` includes `otp`). Off by
 * default until the founder has enrolled.
 */
export function mfaRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.MFA_REQUIRED?.trim().toLowerCase() === 'on'
}

/** Whether a token's `amr` claim shows the second factor was checked. */
export function passedMfa(amr: string[] | undefined): boolean {
  return Array.isArray(amr) && amr.includes('otp')
}
