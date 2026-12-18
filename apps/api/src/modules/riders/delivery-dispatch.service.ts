import { HttpException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import {
  DeliveryActorKind,
  DeliveryOfferAcceptedBy,
  DeliveryOfferStatus,
  DeliveryRequestSource,
  DeliveryRequestStatus,
  DeliveryTaskSource,
  DeliveryTaskStatus,
  Prisma,
} from '@prisma/client'
import type { RiderOfferView } from '@hawaleak/types'
import type { PushMessage } from '../push/push.templates'
import { PrismaService } from '../../prisma.service'
import { afterCommit, PushService } from '../push/push.service'
import type { RiderReleaseDto } from './dto/delivery-requests.dto'
import {
  assertNotExcluded,
  assertRiderEligible,
  type DeliveryActor,
  deliveryError,
  isUniqueViolation,
  liveTask,
  lockRequest,
  lockRider,
  moveRequest,
  recordEvent,
  SYSTEM_ACTOR,
  type Tx,
  violatedIndex,
  wasApplied,
} from './delivery-core'
import { offerTtlMs, PRE_PICKUP_TASK_STATUSES } from './delivery-state'
import type { RiderContext } from './rider.guard'
import { RiderTasksService } from './rider-tasks.service'

type Request = Prisma.DeliveryRequestGetPayload<object>
type TaskRow = Prisma.DeliveryTaskGetPayload<object>

/** How the 409 for a lost unique index reads for the action in progress. */
interface UniqueMap {
  rider: HttpException
  request: HttpException
  offer: HttpException
}

const BATCH = 200

const taskSource = (s: DeliveryRequestSource): DeliveryTaskSource =>
  s === DeliveryRequestSource.ADMIN ? DeliveryTaskSource.ADMIN : s === DeliveryRequestSource.BUSINESS_MANUAL ? DeliveryTaskSource.BUSINESS : DeliveryTaskSource.ORDER

/** What an expiry sweep looks at. */
export interface ExpiryScope {
  requestId?: string
  businessId?: string
  riderId?: string
}

/**
 * Offers, assignment and release (ADR-056, delivery-plan 9.2 rows 2 to 6, 13
 * and 14). Every method is one transaction that locks the request row first
 * and the rider row second, re-reads under the lock, checks the arrow, and
 * writes history and audit. The partial unique indexes behind it are the
 * safety net: a unique violation is turned into the same 409.
 */
@Injectable()
export class DeliveryDispatchService {
  private readonly log = new Logger('DeliveryDispatch')

  constructor(
    private readonly prisma: PrismaService,
    private readonly riderTasks: RiderTasksService,
    @Optional() private readonly push?: PushService,
  ) {}

  /** Pushes to riders after the action committed (ADR-029); never blocks or fails it. */
  private notifyRiders(riderIds: string[], id: PushMessage['id'], params?: PushMessage['params']) {
    const push = this.push
    if (!push || riderIds.length === 0) return
    afterCommit(this.log, () => push.sendToRiders(riderIds, { id, params }))
  }

  // --- staff -------------------------------------------------------------------

  /** Row 2: PENDING to OFFERING, an offer to ONE chosen rider. */
  async offer(staffId: string, requestId: string, riderId: string, key?: string) {
    const actor: DeliveryActor = { kind: DeliveryActorKind.ADMIN, userId: staffId }
    let offerId: string | null = null
    await this.guarded(
      {
        rider: deliveryError(409, 'RIDER_BUSY', 'The rider already has an active task'),
        request: deliveryError(409, 'REQUEST_NOT_OFFERABLE', 'The request already has a live attempt'),
        offer: deliveryError(409, 'OFFER_ALREADY_OPEN', 'This rider already has an open offer for the request'),
      },
      () =>
        this.prisma.$transaction(async (tx) => {
          const req = await lockRequest(tx, requestId)
          if (await wasApplied(tx, requestId, key)) return
          if (req.status !== DeliveryRequestStatus.PENDING) {
            throw deliveryError(409, 'REQUEST_NOT_OFFERABLE', `A request that is ${req.status} cannot be offered`)
          }
          const rider = await lockRider(tx, riderId)
          await assertRiderEligible(tx, rider)
          await assertNotExcluded(tx, requestId, riderId)
          const now = new Date()
          const round = req.round + 1
          const offer = await tx.deliveryOffer.create({
            data: { requestId, riderId, round, offeredById: staffId, offeredAt: now, expiresAt: new Date(now.getTime() + offerTtlMs()) },
          })
          offerId = offer.id
          await moveRequest(tx, req, DeliveryRequestStatus.OFFERING, actor, {
            action: 'delivery_offer.created',
            key,
            data: { round },
            after: { offerId: offer.id, riderId, round, expiresAt: offer.expiresAt.toISOString() },
          })
        }),
    )
    const created = offerId as string | null // set inside the transaction callback
    if (created) this.notifyRiders([riderId], 'delivery.offer.new', { requestId, offerId: created })
  }

  /**
   * Row 6: staff override. Only after a phone call with the rider; the
   * required `reason` is stored on the history and the audit row. An
   * ACCEPTED offer (`STAFF_OVERRIDE`) is written so the one-accepted-offer
   * rule holds.
   */
  async assignOverride(staffId: string, requestId: string, riderId: string, reason: string, key?: string) {
    const actor: DeliveryActor = { kind: DeliveryActorKind.ADMIN, userId: staffId }
    let withdrawn: string[] | null = null
    await this.guarded(this.assignErrors(), () =>
      this.prisma.$transaction(async (tx) => {
        const req = await lockRequest(tx, requestId)
        if (await wasApplied(tx, requestId, key)) return
        if (req.status !== DeliveryRequestStatus.PENDING && req.status !== DeliveryRequestStatus.OFFERING) {
          throw deliveryError(409, 'REQUEST_NOT_ASSIGNABLE', `A request that is ${req.status} cannot be assigned`)
        }
        const rider = await lockRider(tx, riderId)
        await assertRiderEligible(tx, rider)
        withdrawn = await this.assignTx(tx, req, riderId, actor, reason.trim(), key)
      }),
    )
    const gone = withdrawn as string[] | null
    if (gone) this.notifyAssigned(riderId, requestId, gone)
  }

  /** The rider who was given the run, and the riders whose open offers it withdrew. */
  private notifyAssigned(riderId: string, requestId: string, withdrawn: string[]) {
    this.notifyRiders([riderId], 'delivery.task.assigned', { requestId })
    this.notifyRiders(withdrawn.filter((r) => r !== riderId), 'delivery.offer.cancelled', { requestId })
  }

  /** Row 14: take the run from the rider before pickup; the request goes back to PENDING. */
  async unassign(staffId: string, requestId: string, reason: string, key?: string) {
    const actor: DeliveryActor = { kind: DeliveryActorKind.ADMIN, userId: staffId }
    let taken: string | null = null
    await this.guarded(this.assignErrors(), () =>
      this.prisma.$transaction(async (tx) => {
        const req = await lockRequest(tx, requestId)
        if (await wasApplied(tx, requestId, key)) return
        const task = await this.requireReleasable(tx, req)
        await this.releaseTx(tx, req, task, actor, reason.trim(), { action: 'delivery_task.unassigned', key })
        taken = task.riderId
      }),
    )
    const from = taken as string | null
    if (from) this.notifyRiders([from], 'delivery.task.unassigned', { requestId })
  }

  /** Row 14: unassign and give the run to another rider in one step (the new rider is checked first). */
  async reassign(staffId: string, requestId: string, riderId: string, reason: string, key?: string) {
    const actor: DeliveryActor = { kind: DeliveryActorKind.ADMIN, userId: staffId }
    let outcome: { taken: string | null; withdrawn: string[] } | null = null
    await this.guarded(this.assignErrors(), () =>
      this.prisma.$transaction(async (tx) => {
        const req = await lockRequest(tx, requestId)
        if (await wasApplied(tx, requestId, key)) return
        const task = await this.requireReleasable(tx, req)
        const rider = await lockRider(tx, riderId)
        // The current rider still holds an active task here, so choosing them again is RIDER_BUSY.
        await assertRiderEligible(tx, rider)
        await this.releaseTx(tx, req, task, actor, reason.trim(), { action: 'delivery_task.unassigned' })
        const pending = await tx.deliveryRequest.findUniqueOrThrow({ where: { id: requestId } })
        const withdrawn = await this.assignTx(tx, pending, riderId, actor, reason.trim(), key)
        outcome = { taken: task.riderId, withdrawn }
      }),
    )
    const done = outcome as { taken: string | null; withdrawn: string[] } | null
    if (done) {
      if (done.taken && done.taken !== riderId) this.notifyRiders([done.taken], 'delivery.task.unassigned', { requestId })
      this.notifyAssigned(riderId, requestId, done.withdrawn)
    }
  }

  // --- rider -------------------------------------------------------------------

  /** GET /rider/offers: the rider's open offers that have not run out. */
  async listOffers(rider: RiderContext): Promise<{ items: RiderOfferView[] }> {
    await this.expireLazy({ riderId: rider.id })
    const rows = await this.prisma.deliveryOffer.findMany({
      where: { riderId: rider.id, status: DeliveryOfferStatus.OFFERED, expiresAt: { gt: new Date() } },
      include: { request: { include: { pickupPlace: { select: { address: true } } } } },
      orderBy: [{ offeredAt: 'desc' }, { id: 'desc' }],
      take: 20,
    })
    return {
      items: rows.map(
        (o): RiderOfferView => ({
          id: o.id,
          requestId: o.requestId,
          status: o.status,
          offeredAt: o.offeredAt.toISOString(),
          expiresAt: o.expiresAt.toISOString(),
          pickup: { label: o.request.pickupLabel, lat: o.request.pickupLat, lng: o.request.pickupLng, address: o.request.pickupPlace.address },
          dropoff: { label: o.request.dropoffLabel, lat: o.request.dropoffLat, lng: o.request.dropoffLng },
          feeGrossPiasters: o.request.feeGrossPiasters,
          goodsCashPiasters: o.request.goodsCashPiasters,
          cashToCollectPiasters: o.request.cashToCollectPiasters,
          cargo: { description: o.request.cargoDescription, sizeClass: o.request.sizeClass },
        }),
      ),
    }
  }

  /**
   * Row 5: the rider accepts. The request row is locked first, so two riders
   * accepting together queue up: the first creates the task and withdraws the
   * other offers, the second finds the request ACTIVE and gets 409
   * `OFFER_TAKEN` with no side effects. A retry of the winner's accept (the
   * same offer) is a 200 with the task.
   */
  async accept(rider: RiderContext, offerId: string) {
    const first = await this.prisma.deliveryOffer.findFirst({ where: { id: offerId, riderId: rider.id }, select: { requestId: true } })
    if (!first) throw new NotFoundException('Offer not found')
    const actor: DeliveryActor = { kind: DeliveryActorKind.RIDER, userId: rider.userId }
    const outcome = await this.guarded(
      {
        rider: deliveryError(409, 'RIDER_BUSY', 'You already have an active task'),
        request: deliveryError(409, 'OFFER_TAKEN', 'Another rider took this run'),
        offer: deliveryError(409, 'OFFER_TAKEN', 'Another rider took this run'),
      },
      () =>
        this.prisma.$transaction(async (tx): Promise<{ taskId: string } | { error: HttpException }> => {
          const req = await lockRequest(tx, first.requestId)
          const offer = await tx.deliveryOffer.findUniqueOrThrow({ where: { id: offerId } })
          const row = await lockRider(tx, rider.id)
          const now = new Date()
          if (offer.status === DeliveryOfferStatus.ACCEPTED) {
            const mine = await tx.deliveryTask.findFirst({ where: { requestId: req.id, riderId: rider.id }, orderBy: { attempt: 'desc' } })
            if (mine) return { taskId: mine.id }
            return { error: deliveryError(409, 'OFFER_TAKEN', 'This offer is no longer open') }
          }
          if (offer.status === DeliveryOfferStatus.OFFERED && offer.expiresAt <= now) {
            await this.expireOfferTx(tx, req, offer.id, now)
            return { error: deliveryError(409, 'OFFER_EXPIRED', 'This offer has run out') }
          }
          if (offer.status === DeliveryOfferStatus.EXPIRED) return { error: deliveryError(409, 'OFFER_EXPIRED', 'This offer has run out') }
          if (offer.status === DeliveryOfferStatus.DECLINED) return { error: deliveryError(409, 'OFFER_NOT_OPEN', 'You declined this offer') }
          if (offer.status !== DeliveryOfferStatus.OFFERED || req.status !== DeliveryRequestStatus.OFFERING) {
            return { error: deliveryError(409, 'OFFER_TAKEN', 'Another rider took this run') }
          }
          await assertRiderEligible(tx, row)
          await tx.deliveryOffer.update({
            where: { id: offer.id },
            data: { status: DeliveryOfferStatus.ACCEPTED, respondedAt: now, acceptedBy: DeliveryOfferAcceptedBy.RIDER },
          })
          await tx.deliveryOffer.updateMany({
            where: { requestId: req.id, status: DeliveryOfferStatus.OFFERED, id: { not: offer.id } },
            data: { status: DeliveryOfferStatus.WITHDRAWN, respondedAt: now },
          })
          const task = await this.createTask(tx, req, rider.id, actor, now)
          await moveRequest(tx, req, DeliveryRequestStatus.ACTIVE, actor, {
            action: 'delivery_task.assigned',
            key: `offer:${offer.id}`,
            after: { taskId: task.id, riderId: rider.id, offerId: offer.id },
          })
          return { taskId: task.id }
        }),
    )
    if ('error' in outcome) throw outcome.error
    return this.riderTasks.get(rider, outcome.taskId)
  }

  /** Row 3: the rider declines (always allowed, no penalty); the request goes back to staff. */
  async decline(rider: RiderContext, offerId: string) {
    const first = await this.prisma.deliveryOffer.findFirst({ where: { id: offerId, riderId: rider.id }, select: { requestId: true } })
    if (!first) throw new NotFoundException('Offer not found')
    const actor: DeliveryActor = { kind: DeliveryActorKind.RIDER, userId: rider.userId }
    const outcome = await this.prisma.$transaction(async (tx): Promise<HttpException | null> => {
      const req = await lockRequest(tx, first.requestId)
      const offer = await tx.deliveryOffer.findUniqueOrThrow({ where: { id: offerId } })
      const now = new Date()
      if (offer.status === DeliveryOfferStatus.DECLINED) return null
      if (offer.status === DeliveryOfferStatus.OFFERED && offer.expiresAt <= now) {
        await this.expireOfferTx(tx, req, offer.id, now)
        return deliveryError(409, 'OFFER_EXPIRED', 'This offer has run out')
      }
      if (offer.status === DeliveryOfferStatus.EXPIRED) return deliveryError(409, 'OFFER_EXPIRED', 'This offer has run out')
      if (offer.status !== DeliveryOfferStatus.OFFERED) return deliveryError(409, 'OFFER_NOT_OPEN', 'This offer is no longer open')
      await tx.deliveryOffer.update({ where: { id: offer.id }, data: { status: DeliveryOfferStatus.DECLINED, respondedAt: now } })
      await this.backToStaffTx(tx, req, offer.id, actor, 'delivery_offer.declined')
      return null
    })
    if (outcome) throw outcome
    return { data: { id: offerId, status: DeliveryOfferStatus.DECLINED } }
  }

  /** Row 13: the rider gives the run back before pickup; the request goes back to PENDING and the rider is not offered it again. */
  async release(rider: RiderContext, taskId: string, dto: RiderReleaseDto) {
    const task = await this.prisma.deliveryTask.findFirst({ where: { id: taskId, riderId: rider.id } })
    if (!task) throw new NotFoundException('Task not found')
    if (!task.requestId) {
      throw deliveryError(409, 'REQUEST_NOT_ACTIVE', 'This task has no delivery request; ask staff to release it')
    }
    const requestId = task.requestId
    const actor: DeliveryActor = { kind: DeliveryActorKind.RIDER, userId: rider.userId }
    const already = () => this.prisma.deliveryStatusHistory.findUnique({ where: { taskId_clientEventId: { taskId, clientEventId: dto.clientEventId } } })
    if (await already()) return this.riderTasks.get(rider, taskId)
    try {
      await this.prisma.$transaction(async (tx) => {
        const req = await lockRequest(tx, requestId)
        const fresh = await tx.deliveryTask.findUniqueOrThrow({ where: { id: taskId } })
        const dup = await tx.deliveryStatusHistory.findUnique({ where: { taskId_clientEventId: { taskId, clientEventId: dto.clientEventId } } })
        if (dup) return
        if (!PRE_PICKUP_TASK_STATUSES.includes(fresh.status) || req.status !== DeliveryRequestStatus.ACTIVE) {
          throw deliveryError(409, 'CANNOT_RELEASE_AFTER_PICKUP', 'You can only give the run back before pickup')
        }
        await this.releaseTx(tx, req, fresh, actor, dto.reason.trim(), { action: 'delivery_task.released', clientEventId: dto.clientEventId })
      })
    } catch (e) {
      if (isUniqueViolation(e) && (await already())) return this.riderTasks.get(rider, taskId)
      throw e
    }
    return this.riderTasks.get(rider, taskId)
  }

  // --- expiry (row 4) ------------------------------------------------------------

  /**
   * Offers whose time ran out become EXPIRED and the request goes back to
   * PENDING (same as a decline). Run by the minute job, and lazily before
   * any read of the affected requests or riders. Returns how many offers it
   * expired.
   */
  async expireDue(opts: { scope?: ExpiryScope; now?: Date; limit?: number } = {}): Promise<number> {
    const now = opts.now ?? new Date()
    const s = opts.scope ?? {}
    const due = await this.prisma.deliveryOffer.findMany({
      where: {
        status: DeliveryOfferStatus.OFFERED,
        expiresAt: { lte: now },
        ...(s.requestId ? { requestId: s.requestId } : {}),
        ...(s.riderId ? { riderId: s.riderId } : {}),
        ...(s.businessId ? { request: { requesterBusinessId: s.businessId } } : {}),
      },
      select: { id: true, requestId: true, riderId: true },
      orderBy: { expiresAt: 'asc' },
      take: opts.limit ?? BATCH,
    })
    let n = 0
    for (const d of due) {
      const done = await this.prisma.$transaction(async (tx) => {
        const req = await lockRequest(tx, d.requestId)
        return this.expireOfferTx(tx, req, d.id, now)
      })
      if (done) {
        n++
        this.notifyRiders([d.riderId], 'delivery.offer.expired', { requestId: d.requestId, offerId: d.id })
      }
    }
    return n
  }

  /** The lazy check before a read: never lets a failed sweep break the read. */
  async expireLazy(scope: ExpiryScope): Promise<void> {
    try {
      await this.expireDue({ scope })
    } catch (e) {
      this.log.warn(`lazy offer expiry failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  // --- transaction pieces ----------------------------------------------------------

  /**
   * Expires one offer if it is still OFFERED and past its time (under the
   * request lock). Returns whether it did.
   */
  private async expireOfferTx(tx: Tx, req: Request, offerId: string, now: Date): Promise<boolean> {
    const res = await tx.deliveryOffer.updateMany({
      where: { id: offerId, status: DeliveryOfferStatus.OFFERED, expiresAt: { lte: now } },
      data: { status: DeliveryOfferStatus.EXPIRED },
    })
    if (res.count === 0) return false
    await this.backToStaffTx(tx, req, offerId, SYSTEM_ACTOR, 'delivery_offer.expired')
    return true
  }

  /** After a decline or an expiry: PENDING again when no other offer is open, else just an event. */
  private async backToStaffTx(tx: Tx, req: Request, offerId: string, actor: DeliveryActor, action: string) {
    const stillOpen = await tx.deliveryOffer.count({ where: { requestId: req.id, status: DeliveryOfferStatus.OFFERED } })
    const note = `offer ${offerId}`
    if (req.status === DeliveryRequestStatus.OFFERING && stillOpen === 0) {
      await moveRequest(tx, req, DeliveryRequestStatus.PENDING, actor, { action, note, after: { offerId } })
    } else {
      await recordEvent(tx, req.id, req.status, req.status, actor, { action, note, after: { offerId } })
    }
  }

  /** A task for one rider's attempt, with its first history row. The request is already locked. */
  private async createTask(tx: Tx, req: Request, riderId: string, actor: DeliveryActor, now: Date): Promise<TaskRow> {
    const attempt = (await tx.deliveryTask.count({ where: { requestId: req.id } })) + 1
    const task = await tx.deliveryTask.create({
      data: {
        source: taskSource(req.source),
        pickupPlaceId: req.pickupPlaceId,
        dropoffLabel: req.dropoffLabel,
        dropoffLat: req.dropoffLat,
        dropoffLng: req.dropoffLng,
        status: DeliveryTaskStatus.ASSIGNED,
        riderId,
        createdById: req.requesterUserId,
        requestId: req.id,
        attempt,
        assignedAt: now,
      },
    })
    await tx.deliveryStatusHistory.create({
      data: { taskId: task.id, from: null, to: DeliveryTaskStatus.ASSIGNED, actorId: actor.userId, actorKind: actor.kind },
    })
    return task
  }

  /** Staff assign with an ACCEPTED (STAFF_OVERRIDE) offer; open offers are withdrawn. Rider and request are locked. */
  private async assignTx(tx: Tx, req: Request, riderId: string, actor: DeliveryActor, reason: string, key?: string): Promise<string[]> {
    const now = new Date()
    const round = req.round + 1
    const open = await tx.deliveryOffer.findMany({ where: { requestId: req.id, status: DeliveryOfferStatus.OFFERED }, select: { riderId: true } })
    await tx.deliveryOffer.updateMany({
      where: { requestId: req.id, status: DeliveryOfferStatus.OFFERED },
      data: { status: DeliveryOfferStatus.WITHDRAWN, respondedAt: now },
    })
    const offer = await tx.deliveryOffer.create({
      data: {
        requestId: req.id,
        riderId,
        round,
        status: DeliveryOfferStatus.ACCEPTED,
        offeredById: actor.userId,
        offeredAt: now,
        expiresAt: new Date(now.getTime() + offerTtlMs()),
        respondedAt: now,
        acceptedBy: DeliveryOfferAcceptedBy.STAFF_OVERRIDE,
      },
    })
    const task = await this.createTask(tx, req, riderId, actor, now)
    await moveRequest(tx, req, DeliveryRequestStatus.ACTIVE, actor, {
      action: 'delivery_task.assigned',
      note: reason,
      reason,
      key,
      data: { round },
      after: { override: true, taskId: task.id, riderId, offerId: offer.id },
    })
    return open.map((o) => o.riderId)
  }

  /** The request's task, which must be ASSIGNED or AT_PICKUP on an ACTIVE request. */
  private async requireReleasable(tx: Tx, req: Request): Promise<TaskRow> {
    if (req.status !== DeliveryRequestStatus.ACTIVE) throw deliveryError(409, 'REQUEST_NOT_ACTIVE', 'The request has no rider to take it from')
    const task = await liveTask(tx, req.id)
    if (!task) throw deliveryError(409, 'REQUEST_NOT_ACTIVE', 'The request has no rider to take it from')
    if (!PRE_PICKUP_TASK_STATUSES.includes(task.status)) {
      throw deliveryError(409, 'CANNOT_RELEASE_AFTER_PICKUP', 'After pickup the run cannot be taken away; cancel it or let the rider finish')
    }
    return task
  }

  /** The attempt ends before pickup: task RELEASED, its offer RELEASED, the request back to PENDING. */
  private async releaseTx(
    tx: Tx,
    req: Request,
    task: TaskRow,
    actor: DeliveryActor,
    reason: string,
    opts: { action: string; key?: string; clientEventId?: string },
  ) {
    const res = await tx.deliveryTask.updateMany({
      where: { id: task.id, status: task.status, version: task.version },
      data: { status: DeliveryTaskStatus.RELEASED, releasedReason: reason, releasedByKind: actor.kind, version: { increment: 1 } },
    })
    if (res.count === 0) throw deliveryError(409, 'REQUEST_CHANGED', 'The request changed; reload and try again')
    await tx.deliveryStatusHistory.create({
      data: {
        taskId: task.id,
        from: task.status,
        to: DeliveryTaskStatus.RELEASED,
        actorId: actor.userId,
        actorKind: actor.kind,
        clientEventId: opts.clientEventId ?? null,
        note: reason,
      },
    })
    await tx.deliveryOffer.updateMany({
      where: { requestId: req.id, status: DeliveryOfferStatus.ACCEPTED },
      data: { status: DeliveryOfferStatus.RELEASED },
    })
    await moveRequest(tx, req, DeliveryRequestStatus.PENDING, actor, {
      action: opts.action,
      note: reason,
      reason,
      key: opts.key,
      after: { taskId: task.id, riderId: task.riderId },
    })
  }

  private assignErrors(): UniqueMap {
    return {
      rider: deliveryError(409, 'RIDER_BUSY', 'The rider already has an active task'),
      request: deliveryError(409, 'REQUEST_CHANGED', 'The request already has a live attempt'),
      offer: deliveryError(409, 'REQUEST_CHANGED', 'The request already has an accepted offer'),
    }
  }

  /** Runs a transaction and turns a lost partial-unique-index race into the mapped 409. */
  private async guarded<T>(map: UniqueMap, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn()
    } catch (e) {
      if (isUniqueViolation(e)) {
        const which = violatedIndex(e)
        if (which) throw map[which]
        throw map.request
      }
      throw e
    }
  }
}
