import { NotFoundException } from '@nestjs/common'
import {
  BusinessRole,
  MembershipStatus,
  Prisma,
  TransferStatus,
} from '@prisma/client'
import { markVerified } from '../business/lifecycle'
import {
  type Actor,
  audit,
  joinBusiness,
  lockBusiness,
  removeMembership,
  upgradeToPlaceOwner,
} from '../business/memberships'
import { CHANGED_MESSAGE, conflict } from './transfer-errors'
import {
  OPEN_TRANSFER_STATUSES,
  canDoTransfer,
  fromOf,
  type TransferAction,
} from './transfer-transitions'

type Tx = Prisma.TransactionClient

export const TRANSFER_OPEN_MESSAGE = 'This business already has an open ownership transfer'

/** What the audit rows carry about a transfer. */
const snap = (t: {
  status: TransferStatus
  fromUserId: string | null
  toUserId: string
  previousOwnerStays: boolean
}) => ({
  status: t.status,
  fromUserId: t.fromUserId,
  toUserId: t.toUserId,
  previousOwnerStays: t.previousOwnerStays,
})

/**
 * The guarded update: the status must still be one the action starts from,
 * so two people (or the job and a person) can never both move it. A miss is
 * a 409, not a second win.
 */
export async function moveTransfer(
  tx: Tx,
  id: string,
  action: TransferAction,
  data: Prisma.OwnershipTransferUncheckedUpdateManyInput,
) {
  const res = await tx.ownershipTransfer.updateMany({
    where: { id, status: { in: fromOf(action) } },
    data: { ...data, version: { increment: 1 } },
  })
  if (res.count !== 1) throw conflict('TRANSFER_CHANGED', CHANGED_MESSAGE)
}

/**
 * Opens a transfer. The caller holds the business lock; one open transfer
 * per business is checked here and by the partial unique index.
 */
export async function openTransfer(
  tx: Tx,
  args: {
    businessId: string
    fromUserId: string | null
    toUserId: string
    status: 'REQUESTED' | 'DISPUTED'
    previousOwnerStays: boolean
    claimId?: string
    reason?: string
    actor: Actor
  },
) {
  const open = await tx.ownershipTransfer.findFirst({
    where: { businessId: args.businessId, status: { in: OPEN_TRANSFER_STATUSES } },
    select: { id: true },
  })
  if (open) throw conflict('TRANSFER_OPEN', TRANSFER_OPEN_MESSAGE)
  let created: { id: string }
  try {
    created = await tx.ownershipTransfer.create({
      data: {
        businessId: args.businessId,
        fromUserId: args.fromUserId,
        toUserId: args.toUserId,
        status: args.status,
        previousOwnerStays: args.previousOwnerStays,
        claimId: args.claimId ?? null,
        reason: args.reason ?? null,
      },
      select: { id: true },
    })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      throw conflict('TRANSFER_OPEN', TRANSFER_OPEN_MESSAGE)
    throw e
  }
  await audit(
    tx,
    args.actor,
    args.status === 'DISPUTED' ? 'transfer.disputed' : 'transfer.requested',
    { type: 'OwnershipTransfer', id: created.id },
    {
      after: {
        ...snap({
          status: args.status,
          fromUserId: args.fromUserId,
          toUserId: args.toUserId,
          previousOwnerStays: args.previousOwnerStays,
        }),
        businessId: args.businessId,
        ...(args.claimId ? { claimId: args.claimId } : {}),
      },
      reason: args.reason,
    },
  )
  return created.id
}

export type CompletionResult = 'COMPLETED' | 'DISPUTED' | 'ALREADY_COMPLETED'

/**
 * Completes a transfer: the one function behind the job (cooling-off over)
 * and the admin's decision (DISPUTED to COMPLETED). One transaction, under
 * the business lock, idempotent.
 *
 * - Already COMPLETED: nothing happens (`ALREADY_COMPLETED`). CANCELLED: 409.
 * - The Owner is no longer the one the transfer was made against: from
 *   ACCEPTED (the job) it becomes DISPUTED with a reason, for the admin to
 *   decide; from DISPUTED (the admin already looked) it is a 409
 *   `OWNER_CHANGED`, so the admin cancels it and opens a new one.
 * - Otherwise the old Owner becomes ADMIN or leaves (nobody is promoted),
 *   then the recipient becomes Owner (a new member, or a role change), each
 *   with the membership `version` guard; the recipient is upgraded to
 *   PLACE_OWNER, and the business is VERIFIED.
 */
export async function completeTransfer(
  tx: Tx,
  transferId: string,
  opts: {
    actor: Actor
    reason?: string
    decidedById?: string | null
    /** Refuse (409) unless the transfer is in one of these statuses (the admin decides DISPUTED only). */
    requireStatus?: TransferStatus[]
  },
): Promise<CompletionResult> {
  const first = await tx.ownershipTransfer.findUnique({
    where: { id: transferId },
    select: { businessId: true },
  })
  if (!first) throw new NotFoundException('Transfer not found')
  await lockBusiness(tx, first.businessId)

  const t = await tx.ownershipTransfer.findUnique({
    where: { id: transferId },
    select: {
      id: true,
      businessId: true,
      status: true,
      fromUserId: true,
      toUserId: true,
      previousOwnerStays: true,
      reason: true,
    },
  })
  if (!t) throw new NotFoundException('Transfer not found')
  if (t.status === TransferStatus.COMPLETED) return 'ALREADY_COMPLETED'
  if (
    !canDoTransfer(t.status, 'complete') ||
    (opts.requireStatus && !opts.requireStatus.includes(t.status))
  )
    throw conflict('TRANSFER_CLOSED', `A transfer that is ${t.status} can not be completed`)

  const owner = await tx.businessMembership.findFirst({
    where: {
      businessId: t.businessId,
      role: BusinessRole.OWNER,
      status: MembershipStatus.ACTIVE,
    },
    select: { id: true, userId: true, role: true, version: true, businessId: true },
  })
  if ((owner?.userId ?? null) !== t.fromUserId) {
    const why = 'The Owner changed since this transfer was made; the platform decides'
    if (t.status !== TransferStatus.ACCEPTED)
      throw conflict('OWNER_CHANGED', 'The Owner changed since this dispute was opened; cancel it and open a new transfer')
    await moveTransfer(tx, t.id, 'object', {
      status: TransferStatus.DISPUTED,
      reason: why,
    })
    await audit(
      tx,
      opts.actor,
      'transfer.disputed',
      { type: 'OwnershipTransfer', id: t.id },
      {
        before: snap(t),
        after: { ...snap(t), status: TransferStatus.DISPUTED, ownerUserId: owner?.userId ?? null },
        reason: why,
      },
    )
    return 'DISPUTED'
  }

  const reason = opts.reason ?? t.reason ?? undefined
  await moveTransfer(tx, t.id, 'complete', {
    status: TransferStatus.COMPLETED,
    decidedById: opts.decidedById ?? null,
    ...(opts.reason ? { reason: opts.reason } : {}),
  })

  // The old Owner steps down first: the one-active-Owner index allows only one.
  if (owner) {
    if (t.previousOwnerStays) {
      const res = await tx.businessMembership.updateMany({
        where: {
          id: owner.id,
          version: owner.version,
          status: MembershipStatus.ACTIVE,
          role: BusinessRole.OWNER,
        },
        data: { role: BusinessRole.ADMIN, version: { increment: 1 } },
      })
      if (res.count !== 1) throw conflict('TRANSFER_CHANGED', CHANGED_MESSAGE)
      await tx.membershipBranch.deleteMany({ where: { membershipId: owner.id } })
      await audit(
        tx,
        opts.actor,
        'membership.role_changed',
        { type: 'BusinessMembership', id: owner.id },
        {
          before: { role: BusinessRole.OWNER },
          after: { role: BusinessRole.ADMIN },
          reason: `Ownership transferred (${t.id}): the previous Owner stays as Admin`,
        },
      )
    } else {
      await removeMembership(tx, owner, opts.actor, {
        reason: `Ownership transferred (${t.id}): the previous Owner left`,
        promote: false,
      })
    }
  }

  // The recipient becomes Owner: a role change if already a member, else a new member.
  const mine = await tx.businessMembership.findUnique({
    where: { businessId_userId: { businessId: t.businessId, userId: t.toUserId } },
    select: { id: true, role: true, status: true, version: true },
  })
  if (mine && mine.status !== MembershipStatus.REMOVED) {
    const res = await tx.businessMembership.updateMany({
      where: { id: mine.id, version: mine.version, status: mine.status },
      data: {
        role: BusinessRole.OWNER,
        status: MembershipStatus.ACTIVE,
        removedAt: null,
        version: { increment: 1 },
      },
    })
    if (res.count !== 1) throw conflict('TRANSFER_CHANGED', CHANGED_MESSAGE)
    await tx.membershipBranch.deleteMany({ where: { membershipId: mine.id } })
    await audit(
      tx,
      opts.actor,
      'membership.role_changed',
      { type: 'BusinessMembership', id: mine.id },
      {
        before: { role: mine.role, status: mine.status },
        after: { role: BusinessRole.OWNER, status: MembershipStatus.ACTIVE },
        reason: `Ownership transferred (${t.id}): the recipient becomes Owner`,
      },
    )
  } else {
    await joinBusiness(tx, {
      businessId: t.businessId,
      userId: t.toUserId,
      role: BusinessRole.OWNER,
      source: 'TRANSFER',
      placeIds: [],
      actor: opts.actor,
      reason: `Ownership transferred (${t.id})`,
      conflictMessage: 'The recipient already belongs to this business',
    })
  }
  await upgradeToPlaceOwner(tx, t.toUserId, opts.actor, `Ownership transferred (${t.id})`)
  await markVerified(tx, {
    businessId: t.businessId,
    actor: opts.actor,
    reason: `Ownership transferred (${t.id})`,
  })
  // In-flight reviews read the version: they must reload after an Owner change.
  await tx.business.update({
    where: { id: t.businessId },
    data: { version: { increment: 1 } },
  })

  await audit(
    tx,
    opts.actor,
    'transfer.completed',
    { type: 'OwnershipTransfer', id: t.id },
    {
      before: snap(t),
      after: { ...snap(t), status: TransferStatus.COMPLETED },
      reason,
    },
  )
  await audit(
    tx,
    opts.actor,
    'business.ownership_transferred',
    { type: 'Business', id: t.businessId },
    {
      before: { ownerUserId: t.fromUserId },
      after: {
        ownerUserId: t.toUserId,
        previousOwnerStays: t.previousOwnerStays,
        transferId: t.id,
      },
      reason,
    },
  )
  return 'COMPLETED'
}

/** Cancels a transfer (the Owner's `cancel`, the job's `expire`, or the platform's). */
export async function cancelTransfer(
  tx: Tx,
  transferId: string,
  action: Extract<TransferAction, 'cancel' | 'expire' | 'platformCancel'>,
  opts: {
    actor: Actor
    reason: string
    decidedById?: string | null
    requireStatus?: TransferStatus[]
  },
) {
  const first = await tx.ownershipTransfer.findUnique({
    where: { id: transferId },
    select: { businessId: true },
  })
  if (!first) throw new NotFoundException('Transfer not found')
  await lockBusiness(tx, first.businessId)
  const t = await tx.ownershipTransfer.findUnique({
    where: { id: transferId },
    select: { id: true, status: true, fromUserId: true, toUserId: true, previousOwnerStays: true },
  })
  if (!t) throw new NotFoundException('Transfer not found')
  if (
    !canDoTransfer(t.status, action) ||
    (opts.requireStatus && !opts.requireStatus.includes(t.status))
  )
    throw conflict('TRANSFER_CLOSED', `A transfer that is ${t.status} can not be cancelled this way`)
  await moveTransfer(tx, t.id, action, {
    status: TransferStatus.CANCELLED,
    reason: opts.reason,
    decidedById: opts.decidedById ?? null,
  })
  await audit(
    tx,
    opts.actor,
    'transfer.cancelled',
    { type: 'OwnershipTransfer', id: t.id },
    { before: snap(t), after: { ...snap(t), status: TransferStatus.CANCELLED }, reason: opts.reason },
  )
}
