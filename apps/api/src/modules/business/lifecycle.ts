import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { BranchStatus, BusinessStatus, Prisma, VerificationStatus } from '@prisma/client'
import { type Actor, audit, lockBusiness } from './memberships'

type Tx = Prisma.TransactionClient

/** Who moves a business: the platform, its owner, or the system. */
export type Mover = 'platform' | 'owner' | 'system'

const S = BusinessStatus
const B = BranchStatus

/**
 * Business status transitions (business-lifecycle.md §2) and who may do
 * each. SUSPENDED → ACTIVE is the "lift"; the target is always the status
 * saved in `suspendedFrom`.
 */
export const BUSINESS_TRANSITIONS: readonly {
  from: BusinessStatus
  to: BusinessStatus
  by: readonly Mover[]
}[] = [
  { from: S.DRAFT, to: S.ACTIVE, by: ['platform'] },
  { from: S.ACTIVE, to: S.SUSPENDED, by: ['platform'] },
  { from: S.SUSPENDED, to: S.ACTIVE, by: ['platform'] },
  { from: S.ACTIVE, to: S.ARCHIVED, by: ['owner', 'platform'] },
  // An owner can't archive their way out of a suspension.
  { from: S.SUSPENDED, to: S.ARCHIVED, by: ['platform'] },
  { from: S.DRAFT, to: S.ARCHIVED, by: ['owner', 'platform', 'system'] },
  { from: S.ARCHIVED, to: S.ACTIVE, by: ['platform'] },
]

export function canMoveBusiness(
  from: BusinessStatus,
  to: BusinessStatus,
  by: Mover,
): boolean {
  return BUSINESS_TRANSITIONS.some(
    (t) => t.from === from && t.to === to && t.by.includes(by),
  )
}

/** Branch status transitions; the same for owner and platform. */
export const BRANCH_TRANSITIONS: readonly [BranchStatus, BranchStatus][] = [
  [B.ACTIVE, B.TEMPORARILY_CLOSED],
  [B.TEMPORARILY_CLOSED, B.ACTIVE],
  // A new reopening date while closed (extend or shorten the closure).
  [B.TEMPORARILY_CLOSED, B.TEMPORARILY_CLOSED],
  [B.ACTIVE, B.INACTIVE],
  [B.TEMPORARILY_CLOSED, B.INACTIVE],
  [B.INACTIVE, B.ACTIVE],
  [B.DRAFT, B.ACTIVE],
]

export function canMoveBranch(from: BranchStatus, to: BranchStatus): boolean {
  return BRANCH_TRANSITIONS.some(([f, t]) => f === from && t === to)
}

/** A temporary closure may be at most this far ahead. */
export const MAX_CLOSURE_DAYS = 180

export type HiddenBy = 'owner' | 'platform'

export type BusinessChange =
  | { kind: 'status'; to: BusinessStatus }
  | { kind: 'hide' }
  | { kind: 'unhide' }

const moverOf = (actor: Actor): Mover =>
  actor.domain === 'platform'
    ? 'platform'
    : actor.domain === 'business'
      ? 'owner'
      : 'system'

const MIN_REASON = 3
const reasonOf = (reason?: string) => reason?.trim() || undefined

function actionFor(from: BusinessStatus, to: BusinessStatus): string {
  if (to === S.SUSPENDED) return 'business.suspended'
  if (from === S.SUSPENDED) return 'business.suspension_lifted'
  if (to === S.ARCHIVED) return 'business.archived'
  if (from === S.ARCHIVED) return 'business.restored'
  return 'business.activated'
}

const stateOf = (b: {
  status: BusinessStatus
  hiddenAt: Date | null
  hiddenBy: string | null
  suspendedFrom: BusinessStatus | null
}) => ({
  status: b.status,
  hiddenAt: b.hiddenAt,
  hiddenBy: b.hiddenBy,
  suspendedFrom: b.suspendedFrom,
})

/**
 * The one place a business's status or hidden state is written: locks the
 * row, checks the caller's version and the transition, updates with a
 * version bump and audits, all in the caller's transaction.
 */
export async function transitionBusiness(
  tx: Tx,
  args: {
    businessId: string
    version: number
    change: BusinessChange
    actor: Actor
    reason?: string
  },
): Promise<void> {
  const { businessId, version, change, actor } = args
  const by = moverOf(actor)
  const reason = reasonOf(args.reason)

  await lockBusiness(tx, businessId)
  const cur = await tx.business.findUnique({
    where: { id: businessId },
    select: {
      status: true,
      hiddenAt: true,
      hiddenBy: true,
      suspendedFrom: true,
      version: true,
    },
  })
  if (!cur) throw new NotFoundException(`Business ${businessId} not found`)
  if (cur.version !== version)
    throw new ConflictException('This business changed since you loaded it')

  const data: Prisma.BusinessUpdateInput = { version: { increment: 1 } }
  let action: string
  let needsReason = false

  if (change.kind === 'status') {
    const from = cur.status
    const to = change.to
    if (
      !canMoveBusiness(from, to, by) ||
      (from === S.SUSPENDED &&
        to !== S.ARCHIVED &&
        to !== (cur.suspendedFrom ?? S.ACTIVE))
    )
      throw new ConflictException(
        `A business can't go from ${from} to ${to} this way`,
      )
    action = actionFor(from, to)
    needsReason = by === 'platform' && (to === S.SUSPENDED || to === S.ARCHIVED)
    data.status = to
    if (to === S.SUSPENDED) data.suspendedFrom = from
    if (from === S.SUSPENDED) data.suspendedFrom = null
    if (to === S.ARCHIVED) data.archivedAt = new Date()
    if (from === S.ARCHIVED) data.archivedAt = null
  } else {
    if (cur.status === S.ARCHIVED)
      throw new ConflictException('This business is archived')
    // `by` is never 'system' here: only routes call this with hide/unhide.
    const who: HiddenBy = by === 'platform' ? 'platform' : 'owner'
    if (change.kind === 'hide') {
      if (cur.hiddenAt && (who === 'owner' || cur.hiddenBy === 'platform'))
        throw new ConflictException(
          cur.hiddenBy === 'platform' && who === 'owner'
            ? 'Hidden by Hawaleak; contact support'
            : 'This business is already hidden',
        )
      action = 'business.hidden'
      needsReason = by === 'platform'
      data.hiddenAt = new Date()
      data.hiddenBy = who
    } else {
      if (!cur.hiddenAt) throw new ConflictException('This business is not hidden')
      if (who === 'owner' && cur.hiddenBy !== 'owner')
        throw new ConflictException('Hidden by Hawaleak; contact support')
      action = 'business.unhidden'
      data.hiddenAt = null
      data.hiddenBy = null
    }
  }

  if (needsReason && (reason?.length ?? 0) < MIN_REASON)
    throw new BadRequestException('A reason is required')

  const updated = await tx.business.update({
    where: { id: businessId },
    data,
    select: {
      status: true,
      hiddenAt: true,
      hiddenBy: true,
      suspendedFrom: true,
    },
  })
  await audit(
    tx,
    actor,
    action,
    { type: 'Business', id: businessId },
    { before: stateOf(cur), after: stateOf(updated), reason },
  )
}

/**
 * Moves a branch (place) between statuses; locks its business and place,
 * refuses an archived business, and audits, in the caller's transaction.
 * `reopensAt` is only kept for TEMPORARILY_CLOSED.
 */
export async function changeBranchStatus(
  tx: Tx,
  args: {
    businessId: string
    placeId: string
    to: BranchStatus
    reopensAt?: Date | null
    actor: Actor
    reason?: string
  },
): Promise<void> {
  const { businessId, placeId, to, actor } = args
  await lockBusiness(tx, businessId)
  await tx.$executeRaw`SELECT id FROM "Place" WHERE id = ${placeId} FOR UPDATE`
  const place = await tx.place.findUnique({
    where: { id: placeId },
    select: { businessId: true, branchStatus: true, reopensAt: true },
  })
  if (!place || place.businessId !== businessId)
    throw new NotFoundException(`Place ${placeId} not found`)
  const biz = await tx.business.findUnique({
    where: { id: businessId },
    select: { status: true },
  })
  if (biz?.status === S.ARCHIVED)
    throw new ConflictException('This business is archived')
  // A draft goes live only through the platform's approval (P2.7).
  if (biz?.status === S.DRAFT && to === B.ACTIVE && actor.domain !== 'platform')
    throw new ConflictException('This business is a draft awaiting approval')
  if (!canMoveBranch(place.branchStatus, to))
    throw new ConflictException(
      `A branch can't go from ${place.branchStatus} to ${to}`,
    )
  const reopensAt = to === B.TEMPORARILY_CLOSED ? (args.reopensAt ?? null) : null
  await tx.place.update({
    where: { id: placeId },
    data: { branchStatus: to, reopensAt },
  })
  await audit(
    tx,
    actor,
    'branch.status_changed',
    { type: 'Place', id: placeId },
    {
      before: { branchStatus: place.branchStatus, reopensAt: place.reopensAt },
      after: { branchStatus: to, reopensAt },
      reason: reasonOf(args.reason),
    },
  )
}

/**
 * The `reopensAt` to store for a requested branch status: required (future,
 * at most 180 days ahead) for TEMPORARILY_CLOSED, dropped otherwise.
 */
export function resolveReopensAt(
  to: BranchStatus,
  reopensAt: string | undefined,
  now = new Date(),
): Date | null {
  if (to !== B.TEMPORARILY_CLOSED) return null
  const at = reopensAt ? new Date(reopensAt) : null
  if (!at || Number.isNaN(at.getTime()))
    throw new BadRequestException('reopensAt is required for a temporary closure')
  if (at <= now) throw new BadRequestException('reopensAt must be in the future')
  if (at.getTime() - now.getTime() > MAX_CLOSURE_DAYS * 86_400_000)
    throw new BadRequestException(
      `reopensAt can be at most ${MAX_CLOSURE_DAYS} days ahead`,
    )
  return at
}

/**
 * Marks a business VERIFIED (a redeemed claim card or an approved claim,
 * P2.3) and audits it; does nothing if it already is. The caller holds the
 * business lock (`lockBusiness`).
 */
export async function markVerified(
  tx: Tx,
  args: { businessId: string; actor: Actor; reason?: string },
): Promise<void> {
  const { businessId, actor } = args
  const cur = await tx.business.findUnique({
    where: { id: businessId },
    select: { verification: true },
  })
  if (!cur) throw new NotFoundException(`Business ${businessId} not found`)
  if (cur.verification === VerificationStatus.VERIFIED) return
  await tx.business.update({
    where: { id: businessId },
    data: {
      verification: VerificationStatus.VERIFIED,
      verifiedAt: new Date(),
      version: { increment: 1 },
    },
  })
  await audit(
    tx,
    actor,
    'business.verified',
    { type: 'Business', id: businessId },
    {
      before: { verification: cur.verification },
      after: { verification: VerificationStatus.VERIFIED },
      reason: reasonOf(args.reason),
    },
  )
}
