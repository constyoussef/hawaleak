import { ConflictException, HttpException, NotFoundException } from '@nestjs/common'
import {
  DeliveryActorKind,
  DeliveryRequestStatus,
  DeliveryTaskStatus,
  Prisma,
  RiderStatus,
} from '@prisma/client'
import type { DeliveryErrorCode } from '@hawaleak/types'
import { audit, type Actor } from '../business/memberships'
import { canMoveRequest, LIVE_TASK_STATUSES } from './delivery-state'
import { ACTIVE_STATUSES } from './rider-state-machine'

export type Tx = Prisma.TransactionClient

/** Who performs a transition: the history kind, the audit domain and the user. */
export interface DeliveryActor {
  kind: DeliveryActorKind
  userId: string | null
}

const DOMAIN: Record<DeliveryActorKind, Actor['domain']> = {
  [DeliveryActorKind.ADMIN]: 'platform',
  [DeliveryActorKind.BUSINESS]: 'business',
  [DeliveryActorKind.RIDER]: 'rider',
  [DeliveryActorKind.SYSTEM]: 'system',
}

export const auditActor = (a: DeliveryActor): Actor => ({ id: a.userId, domain: DOMAIN[a.kind] })

export const SYSTEM_ACTOR: DeliveryActor = { kind: DeliveryActorKind.SYSTEM, userId: null }

/** `{statusCode, error, code, message, data?}` like the rest of the rider and delivery routes. */
export function deliveryError(status: 400 | 404 | 409, code: DeliveryErrorCode, message: string, data?: unknown): HttpException {
  const body = { statusCode: status, error: status === 409 ? 'Conflict' : status === 404 ? 'Not Found' : 'Bad Request', code, message, ...(data === undefined ? {} : { data }) }
  return status === 409 ? new ConflictException(body) : new HttpException(body, status)
}

export const isUniqueViolation = (e: unknown): boolean =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'

/** The text of a database error: constraint and index names appear in it (meta and message). */
export function dbErrorText(e: unknown): string {
  if (e instanceof Prisma.PrismaClientKnownRequestError) return `${e.message} ${JSON.stringify(e.meta ?? {})}`
  return e instanceof Error ? e.message : String(e)
}

/** Which of our partial unique indexes a unique violation came from (best effort; null when unknown). */
export function violatedIndex(e: unknown): 'rider' | 'request' | 'offer' | null {
  const t = dbErrorText(e)
  if (t.includes('delivery_task_one_active_per_rider')) return 'rider'
  if (t.includes('delivery_task_one_live_per_request')) return 'request'
  if (t.includes('delivery_offer_one_accepted') || t.includes('delivery_offer_one_open_per_rider')) return 'offer'
  return null
}

/**
 * Locks the request row for the rest of the transaction and returns it fresh.
 * Lock order is always request first, then rider (delivery-plan 9.2), so two
 * transactions can never wait on each other.
 */
export async function lockRequest(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "DeliveryRequest" WHERE id = ${id} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundException('Delivery request not found')
  return tx.deliveryRequest.findUniqueOrThrow({ where: { id } })
}

/** Locks the rider row (after the request) and returns it fresh. */
export async function lockRider(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "RiderProfile" WHERE id = ${id} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundException('Rider not found')
  return tx.riderProfile.findUniqueOrThrow({ where: { id } })
}

/**
 * Whether a rider may be given a run now (row 2): ACTIVE, available, no
 * active task. Zone, document and cash-cap checks arrive with their phases.
 * Call it after `lockRider`, inside the same transaction.
 */
export async function assertRiderEligible(tx: Tx, rider: { id: string; status: RiderStatus; available: boolean }) {
  if (rider.status !== RiderStatus.ACTIVE || !rider.available) {
    throw deliveryError(409, 'RIDER_NOT_AVAILABLE', 'The rider is not active and available')
  }
  const busy = await tx.deliveryTask.count({ where: { riderId: rider.id, status: { in: ACTIVE_STATUSES } } })
  if (busy > 0) throw deliveryError(409, 'RIDER_BUSY', 'The rider already has an active task')
}

/** A rider who gave this request back is not offered it again in the next round (row 13); staff can still override. */
export async function assertNotExcluded(tx: Tx, requestId: string, riderId: string) {
  const gaveBack = await tx.deliveryTask.count({
    where: { requestId, riderId, status: DeliveryTaskStatus.RELEASED, releasedByKind: DeliveryActorKind.RIDER },
  })
  if (gaveBack > 0) throw deliveryError(409, 'RIDER_EXCLUDED', 'This rider gave the run back and is not offered it again')
}

/** The request's one live task, if any. */
export function liveTask(tx: Tx, requestId: string) {
  return tx.deliveryTask.findFirst({ where: { requestId, status: { in: LIVE_TASK_STATUSES } }, orderBy: { attempt: 'desc' } })
}

export interface MoveOptions {
  action: string
  note?: string | null
  /** The transition's idempotency key (unique per request). */
  key?: string | null
  data?: Prisma.DeliveryRequestUncheckedUpdateManyInput
  /** Extra audit fields. */
  after?: object
  reason?: string
}

/**
 * The one way a request changes status: checks the arrow, updates with an
 * optimistic `(status, version)` match (the row is already locked), writes
 * the request event and the audit row.
 */
export async function moveRequest(
  tx: Tx,
  req: { id: string; status: DeliveryRequestStatus; version: number },
  to: DeliveryRequestStatus,
  actor: DeliveryActor,
  opts: MoveOptions,
) {
  if (req.status !== to && !canMoveRequest(req.status, to)) {
    throw deliveryError(409, 'REQUEST_CHANGED', `A request cannot go from ${req.status} to ${to}`)
  }
  const res = await tx.deliveryRequest.updateMany({
    where: { id: req.id, status: req.status, version: req.version },
    data: { ...opts.data, status: to, version: { increment: 1 } },
  })
  if (res.count === 0) throw deliveryError(409, 'REQUEST_CHANGED', 'The request changed; reload and try again')
  await recordEvent(tx, req.id, req.status, to, actor, opts)
}

/** A request event plus its audit row, for an event that does not move the request. */
export async function recordEvent(
  tx: Tx,
  requestId: string,
  from: DeliveryRequestStatus | null,
  to: DeliveryRequestStatus,
  actor: DeliveryActor,
  opts: Pick<MoveOptions, 'action' | 'note' | 'key' | 'after' | 'reason'>,
) {
  await tx.deliveryRequestEvent.create({
    data: {
      requestId,
      from,
      to,
      action: opts.action,
      actorKind: actor.kind,
      actorId: actor.userId,
      note: opts.note ?? null,
      idempotencyKey: opts.key ?? null,
    },
  })
  await audit(tx, auditActor(actor), opts.action, { type: 'DeliveryRequest', id: requestId }, {
    before: from ? { status: from } : null,
    after: { status: to, ...opts.after },
    reason: opts.reason,
  })
}

/** Whether this transition already happened under the same key (a retry). */
export async function wasApplied(tx: Tx, requestId: string, key: string | undefined | null): Promise<boolean> {
  if (!key) return false
  const n = await tx.deliveryRequestEvent.count({ where: { requestId, idempotencyKey: key } })
  return n > 0
}

/**
 * Moves a request along with its task when the task changes on its own (a
 * rider's DELIVERED, a staff "returned" on the old task route). Locks the
 * request first; does nothing for a task with no request or a request that
 * is no longer ACTIVE.
 */
export async function syncRequestWithTask(
  tx: Tx,
  requestId: string | null,
  to: DeliveryRequestStatus,
  actor: DeliveryActor,
  opts: MoveOptions,
) {
  if (!requestId) return
  const req = await lockRequest(tx, requestId)
  if (req.status !== DeliveryRequestStatus.ACTIVE) return
  await moveRequest(tx, req, to, actor, opts)
}
