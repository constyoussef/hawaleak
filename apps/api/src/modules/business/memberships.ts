import { ConflictException } from '@nestjs/common'
import { BusinessRole, MembershipStatus, Prisma, UserRole } from '@prisma/client'

type Tx = Prisma.TransactionClient

/** Who did it, for the audit log. */
export interface Actor {
  id: string | null
  domain: 'platform' | 'business' | 'system' | 'rider'
}

/** How a membership came to be (BusinessMembership.source). */
export type MembershipSource = 'CARD' | 'INVITE' | 'MIGRATION' | 'ADMIN' | 'OWNER_DRAFT' | 'ONLINE_CLAIM' | 'TRANSFER'

/** Members created by claim cards; MIGRATION rows were card claims before P1.3. */
export const CARD_SOURCES: MembershipSource[] = ['CARD', 'MIGRATION']

export async function audit(
  tx: Tx,
  actor: Actor,
  action: string,
  entity: { type: string; id: string },
  change: { before?: object | null; after?: object | null; reason?: string },
) {
  await tx.auditEvent.create({
    data: {
      actorId: actor.id,
      actorDomain: actor.domain,
      action,
      entityType: entity.type,
      entityId: entity.id,
      before: (change.before ?? undefined) as Prisma.InputJsonValue | undefined,
      after: (change.after ?? undefined) as Prisma.InputJsonValue | undefined,
      reason: change.reason ?? null,
    },
  })
}

/**
 * A plain user who becomes an Owner turns into a place owner, as a redeemed
 * card makes one. Sessions re-read the account's role on every request
 * (JwtStrategy), so the owner routes work at once. Any other role is left
 * alone. Audited as `user.role_changed` by the given actor.
 */
export async function upgradeToPlaceOwner(
  tx: Tx,
  userId: string,
  actor: Actor,
  reason: string,
) {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } })
  if (user?.role !== UserRole.USER) return
  await tx.user.update({ where: { id: userId }, data: { role: UserRole.PLACE_OWNER } })
  await audit(
    tx,
    actor,
    'user.role_changed',
    { type: 'User', id: userId },
    {
      before: { role: UserRole.USER },
      after: { role: UserRole.PLACE_OWNER },
      reason,
    },
  )
}

/**
 * Serialises membership changes on one business (Owner rules, card limits),
 * for the rest of the transaction.
 */
export async function lockBusiness(tx: Tx, businessId: string) {
  await tx.$executeRaw`SELECT id FROM "Business" WHERE id = ${businessId} FOR UPDATE`
}

/**
 * The business of a place, locked; created on the spot (like the P1.3
 * backfill) for a place that has none yet. Null when the place is gone.
 */
export async function lockPlaceBusiness(
  tx: Tx,
  placeId: string,
): Promise<string | null> {
  await tx.$executeRaw`SELECT id FROM "Place" WHERE id = ${placeId} FOR UPDATE`
  const place = await tx.place.findUnique({
    where: { id: placeId },
    select: { businessId: true, name: true, nameAr: true, categoryId: true },
  })
  if (!place) return null
  let businessId = place.businessId
  if (!businessId) {
    const created = await tx.business.create({
      data: {
        name: place.name,
        nameAr: place.nameAr,
        primaryCategoryId: place.categoryId,
      },
      select: { id: true },
    })
    businessId = created.id
    await tx.place.update({ where: { id: placeId }, data: { businessId } })
  }
  await lockBusiness(tx, businessId)
  return businessId
}

type MembershipRow = {
  id: string
  businessId: string
  userId: string
  role: BusinessRole
  status: MembershipStatus
  source: string
  branches: { placeId: string }[]
}

const membershipSelect = {
  id: true,
  businessId: true,
  userId: true,
  role: true,
  status: true,
  source: true,
  branches: { select: { placeId: true } },
} as const

export const snapshot = (
  m: Pick<MembershipRow, 'role' | 'status' | 'source'> & { placeIds: string[] },
) => ({
  role: m.role,
  status: m.status,
  source: m.source,
  placeIds: m.placeIds,
})

/** True when this user already counts as a member (active or suspended). */
export async function isMember(
  tx: Tx,
  businessId: string,
  userId: string,
): Promise<boolean> {
  const m = await tx.businessMembership.findUnique({
    where: { businessId_userId: { businessId, userId } },
    select: { status: true },
  })
  return (
    !!m &&
    (m.status === MembershipStatus.ACTIVE ||
      m.status === MembershipStatus.SUSPENDED)
  )
}

/**
 * Make the user an active member: a new row, or a removed one brought back
 * with the new role and branches. The caller holds the business lock and has
 * already refused existing members (isMember); a duplicate that slipped
 * through still gives the 409 `conflictMessage`.
 */
export async function joinBusiness(
  tx: Tx,
  args: {
    businessId: string
    userId: string
    role: BusinessRole
    source: MembershipSource
    placeIds: string[]
    actor: Actor
    reason: string
    conflictMessage: string
  },
) {
  const { businessId, userId, role, source, placeIds } = args
  const prev = await tx.businessMembership.findUnique({
    where: { businessId_userId: { businessId, userId } },
    select: membershipSelect,
  })
  if (
    prev &&
    (prev.status === MembershipStatus.ACTIVE ||
      prev.status === MembershipStatus.SUSPENDED)
  ) {
    throw new ConflictException(args.conflictMessage)
  }
  const branches = { create: placeIds.map((placeId) => ({ placeId })) }
  let id: string
  try {
    if (prev) {
      await tx.membershipBranch.deleteMany({ where: { membershipId: prev.id } })
      await tx.businessMembership.update({
        where: { id: prev.id },
        data: {
          role,
          source,
          status: MembershipStatus.ACTIVE,
          removedAt: null,
          version: { increment: 1 },
          branches,
        },
      })
      id = prev.id
    } else {
      ;({ id } = await tx.businessMembership.create({
        data: {
          businessId,
          userId,
          role,
          source,
          status: MembershipStatus.ACTIVE,
          branches,
        },
        select: { id: true },
      }))
    }
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      throw new ConflictException(args.conflictMessage)
    }
    throw e
  }
  await audit(
    tx,
    args.actor,
    'membership.created',
    { type: 'BusinessMembership', id },
    {
      before: prev
        ? {
            ...snapshot({
              ...prev,
              placeIds: prev.branches.map((b) => b.placeId),
            }),
          }
        : null,
      after: {
        businessId,
        userId,
        ...snapshot({
          role,
          status: MembershipStatus.ACTIVE,
          source,
          placeIds,
        }),
      },
      reason: args.reason,
    },
  )
  return id
}

/**
 * Remove an active member (the caller holds the business lock and has
 * checked who may remove whom). Removing the Owner promotes the oldest active
 * Admin to Owner when `promote` is set; otherwise the business is left
 * without an Owner. Returns the promoted membership id, if any.
 */
export async function removeMembership(
  tx: Tx,
  m: { id: string; businessId: string; role: BusinessRole },
  actor: Actor,
  opts: { reason: string; promote: boolean },
): Promise<string | null> {
  const removed = await tx.businessMembership.updateMany({
    where: { id: m.id, status: MembershipStatus.ACTIVE },
    data: {
      status: MembershipStatus.REMOVED,
      removedAt: new Date(),
      version: { increment: 1 },
    },
  })
  if (removed.count !== 1)
    throw new ConflictException(
      'This member was changed by someone else; reload',
    )
  await audit(
    tx,
    actor,
    'membership.removed',
    { type: 'BusinessMembership', id: m.id },
    {
      before: { status: MembershipStatus.ACTIVE, role: m.role },
      after: { status: MembershipStatus.REMOVED, role: m.role },
      reason: opts.reason,
    },
  )
  if (m.role !== BusinessRole.OWNER || !opts.promote) return null

  // The Owner row is REMOVED above, so the one-active-Owner index allows this.
  const heir = await tx.businessMembership.findFirst({
    where: {
      businessId: m.businessId,
      status: MembershipStatus.ACTIVE,
      role: BusinessRole.ADMIN,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true },
  })
  if (!heir) return null
  await tx.membershipBranch.deleteMany({ where: { membershipId: heir.id } })
  await tx.businessMembership.update({
    where: { id: heir.id },
    data: { role: BusinessRole.OWNER, version: { increment: 1 } },
  })
  await audit(
    tx,
    actor,
    'membership.role_changed',
    { type: 'BusinessMembership', id: heir.id },
    {
      before: { role: BusinessRole.ADMIN },
      after: { role: BusinessRole.OWNER },
      reason: 'Owner removed: the oldest Admin becomes Owner',
    },
  )
  return heir.id
}
