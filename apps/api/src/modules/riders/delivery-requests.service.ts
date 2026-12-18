import { createHash } from 'node:crypto'
import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import {
  BranchStatus,
  BusinessStatus,
  DeliveryActorKind,
  DeliveryOfferStatus,
  DeliveryRequestSource,
  DeliveryRequestStatus,
  DeliveryTaskStatus,
  Prisma,
  VerificationStatus,
} from '@prisma/client'
import type {
  AdminDeliveryRequestView,
  DeliveryOfferView,
  DeliveryQuote,
  DeliveryRequestView,
  DeliveryTimelineEntry,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { afterCommit, PushService } from '../push/push.service'
import { normalizePhone } from '../auth/phone'
import { BusinessAccess } from '../business/business-access.service'
import { haversineKm } from '../places/geo'
import type {
  AdminDeliveryCreateDto,
  AdminDeliveryListQueryDto,
  BusinessDeliveryCreateDto,
  BusinessDeliveryListQueryDto,
  DeliveryQuoteQueryDto,
} from './dto/delivery-requests.dto'
import {
  type DeliveryActor,
  deliveryError,
  isUniqueViolation,
  liveTask,
  lockRequest,
  moveRequest,
  recordEvent,
  wasApplied,
} from './delivery-core'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { isLiveRequest, PRE_PICKUP_TASK_STATUSES } from './delivery-state'

const REQUEST_INCLUDE = {
  tasks: {
    orderBy: { attempt: 'desc' },
    take: 1,
    include: { rider: { select: { id: true, displayName: true } } },
  },
} satisfies Prisma.DeliveryRequestInclude

type RequestRow = Prisma.DeliveryRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>

const ENDED_TASK: DeliveryTaskStatus[] = [DeliveryTaskStatus.RELEASED, DeliveryTaskStatus.CANCELLED]

/** Create is a 201 for a new request and a 200 with the first response for a retry. */
export interface CreateResult {
  data: DeliveryRequestView
  created: boolean
}

/**
 * Delivery requests for the shop and for staff (ADR-056, delivery-plan 9.2
 * rows 1, 16 and 18): create, read, list and cancel. Offers, assignment and
 * release live in `DeliveryDispatchService`.
 */
@Injectable()
export class DeliveryRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccess,
    private readonly dispatch: DeliveryDispatchService,
    @Optional() private readonly push?: PushService,
  ) {}

  private readonly log = new Logger('DeliveryRequests')

  // --- shop (business audience) ---------------------------------------------

  /** GET /businesses/:businessId/deliveries/quote. Fee 0 until pricing rules exist (phase 6). */
  async quote(userId: string, businessId: string, q: DeliveryQuoteQueryDto): Promise<DeliveryQuote> {
    await this.access.require(userId, businessId, 'deliveries.request', q.placeId)
    const place = await this.prisma.place.findFirst({
      where: { id: q.placeId, businessId },
      select: { lat: true, lng: true },
    })
    if (!place) throw new NotFoundException('Place not found')
    const km = haversineKm(place.lat, place.lng, q.dropoffLat, q.dropoffLng)
    return { data: { feeGrossPiasters: 0, distanceKmStraightLine: Math.round(km * 100) / 100, pricingRuleId: null } }
  }

  /** POST /businesses/:businessId/deliveries (row 1). `key` is the `Idempotency-Key` header. */
  async createForBusiness(userId: string, businessId: string, key: string, dto: BusinessDeliveryCreateDto): Promise<CreateResult> {
    await this.access.require(userId, businessId, 'deliveries.request', dto.placeId)
    const place = await this.prisma.place.findFirst({
      where: { id: dto.placeId, businessId },
      select: { id: true, name: true, nameAr: true, lat: true, lng: true, phone: true, branchStatus: true, business: { select: { status: true, verification: true } } },
    })
    if (!place || !place.business) throw new NotFoundException('Place not found')
    const body = this.normalize(dto)
    const hash = hashOf({ businessId, placeId: place.id, ...body })

    const prior = await this.findByKey(userId, key)
    if (prior) return this.replayOrClash(prior, hash)

    if (place.business.status !== BusinessStatus.ACTIVE) {
      throw deliveryError(409, 'BUSINESS_NOT_ACTIVE', 'The business is not active')
    }
    if (place.business.verification !== VerificationStatus.VERIFIED) {
      throw deliveryError(409, 'BUSINESS_NOT_VERIFIED', 'The business is not verified yet')
    }
    if (place.branchStatus !== BranchStatus.ACTIVE) {
      throw deliveryError(409, 'BRANCH_NOT_ACTIVE', 'This branch is not active')
    }
    // The shop's cash opt-in arrives with phase 6; until then no shop may hold goods cash.
    const goods = dto.goodsCashPiasters ?? 0
    if (goods > 0) throw deliveryError(409, 'GOODS_CASH_NOT_ALLOWED', 'This shop is not set up to collect goods money')

    const actor: DeliveryActor = { kind: DeliveryActorKind.BUSINESS, userId }
    const data: Prisma.DeliveryRequestUncheckedCreateInput = {
      source: DeliveryRequestSource.BUSINESS_MANUAL,
      requesterUserId: userId,
      requesterBusinessId: businessId,
      requesterPlaceId: place.id,
      idempotencyKey: key,
      idempotencyHash: hash,
      pickupPlaceId: place.id,
      pickupLabel: place.nameAr ?? place.name,
      pickupLat: place.lat,
      pickupLng: place.lng,
      pickupPhone: place.phone,
      ...body.columns,
      feePayer: dto.feePayer ?? 'CUSTOMER_CASH',
      goodsCashPiasters: goods,
      cashToCollectPiasters: goods,
    }
    return this.insert(userId, key, hash, data, actor)
  }

  /** GET /businesses/:businessId/deliveries */
  async listForBusiness(userId: string, businessId: string, q: BusinessDeliveryListQueryDto) {
    const grant = await this.access.require(userId, businessId, 'deliveries.view')
    const where: Prisma.DeliveryRequestWhereInput = {
      requesterBusinessId: businessId,
      ...(q.status ? { status: q.status as DeliveryRequestStatus } : {}),
      ...this.placeScope(grant.placeIds, q.placeId),
      ...this.dateRange(q.from, q.to),
    }
    await this.dispatch.expireLazy({ businessId })
    const [rows, total] = await Promise.all([
      this.prisma.deliveryRequest.findMany({
        where,
        include: REQUEST_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.deliveryRequest.count({ where }),
    ])
    return { items: rows.map((r) => this.businessView(r)), total, page: q.page, pageSize: q.pageSize }
  }

  /** GET /businesses/:businessId/deliveries/:id: another business's or an out-of-limit branch's request is 404. */
  async getForBusiness(userId: string, businessId: string, id: string): Promise<{ data: DeliveryRequestView }> {
    const grant = await this.access.require(userId, businessId, 'deliveries.view')
    await this.dispatch.expireLazy({ requestId: id })
    const row = await this.prisma.deliveryRequest.findFirst({ where: { id, requesterBusinessId: businessId }, include: REQUEST_INCLUDE })
    if (!row || (grant.placeIds.length && !grant.placeIds.includes(row.requesterPlaceId ?? ''))) {
      throw new NotFoundException('Delivery request not found')
    }
    return { data: await this.withTimeline(this.businessView(row), id, false) }
  }

  /** POST /businesses/:businessId/deliveries/:id/cancel (row 16). */
  async cancelForBusiness(userId: string, businessId: string, id: string, reason: string, key?: string) {
    const row = await this.prisma.deliveryRequest.findFirst({ where: { id, requesterBusinessId: businessId }, select: { requesterPlaceId: true } })
    // 404 for another business's request, and for a branch the member is not limited to.
    await this.access.require(userId, businessId, 'deliveries.cancel', row?.requesterPlaceId ?? undefined)
    if (!row) throw new NotFoundException('Delivery request not found')
    await this.cancel(id, { kind: DeliveryActorKind.BUSINESS, userId }, reason, key ?? 'cancel')
    return this.getForBusiness(userId, businessId, id)
  }

  // --- staff (platform audience) ---------------------------------------------

  /** POST /platform/delivery/requests: a staff request (source ADMIN), no business. */
  async createForAdmin(userId: string, dto: AdminDeliveryCreateDto, key?: string): Promise<{ data: AdminDeliveryRequestView; created: boolean }> {
    const place = await this.prisma.place.findUnique({
      where: { id: dto.pickupPlaceId },
      select: { id: true, name: true, nameAr: true, lat: true, lng: true, phone: true },
    })
    if (!place) throw deliveryError(400, 'REQUEST_NOT_OFFERABLE', 'Pickup place not found')
    const body = this.normalize(dto)
    const hash = hashOf({ admin: true, placeId: place.id, ...body })
    if (key) {
      const prior = await this.findByKey(userId, key)
      if (prior) {
        const r = await this.replayOrClash(prior, hash)
        return { data: await this.adminViewById(r.data.id), created: false }
      }
    }
    const data: Prisma.DeliveryRequestUncheckedCreateInput = {
      source: DeliveryRequestSource.ADMIN,
      requesterUserId: userId,
      idempotencyKey: key ?? null,
      idempotencyHash: key ? hash : null,
      pickupPlaceId: place.id,
      pickupLabel: place.nameAr ?? place.name,
      pickupLat: place.lat,
      pickupLng: place.lng,
      pickupPhone: place.phone,
      ...body.columns,
    }
    const r = await this.insert(userId, key ?? null, hash, data, { kind: DeliveryActorKind.ADMIN, userId })
    return { data: await this.adminViewById(r.data.id), created: r.created }
  }

  /** GET /platform/delivery/requests */
  async listForAdmin(q: AdminDeliveryListQueryDto) {
    const where: Prisma.DeliveryRequestWhereInput = {
      ...(q.status ? { status: q.status as DeliveryRequestStatus } : {}),
      ...(q.businessId ? { requesterBusinessId: q.businessId } : {}),
      ...(q.placeId ? { pickupPlaceId: q.placeId } : {}),
      ...(q.riderId ? { tasks: { some: { riderId: q.riderId } } } : {}),
      ...this.dateRange(q.from, q.to),
    }
    await this.dispatch.expireLazy({})
    const [rows, total] = await Promise.all([
      this.prisma.deliveryRequest.findMany({
        where,
        include: REQUEST_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.deliveryRequest.count({ where }),
    ])
    return { items: rows.map((r) => this.adminView(r)), total, page: q.page, pageSize: q.pageSize }
  }

  /** GET /platform/delivery/requests/:id: the request with timeline and every offer. */
  async getForAdmin(id: string): Promise<{ data: AdminDeliveryRequestView }> {
    await this.dispatch.expireLazy({ requestId: id })
    return { data: await this.adminViewById(id, true) }
  }

  /** POST /platform/delivery/requests/:id/cancel (row 18). */
  async cancelForAdmin(userId: string, id: string, reason: string, key?: string) {
    await this.cancel(id, { kind: DeliveryActorKind.ADMIN, userId }, reason, key ?? 'cancel')
    return this.getForAdmin(id)
  }

  /** Re-reads a request for staff after a dispatch action. */
  async adminViewById(id: string, detail = false): Promise<AdminDeliveryRequestView> {
    const row = await this.prisma.deliveryRequest.findUnique({ where: { id }, include: REQUEST_INCLUDE })
    if (!row) throw new NotFoundException('Delivery request not found')
    const view = this.adminView(row)
    if (!detail) return view
    const [timeline, offers] = await Promise.all([
      this.timeline(id, true),
      this.prisma.deliveryOffer.findMany({
        where: { requestId: id },
        include: { rider: { select: { displayName: true } } },
        orderBy: [{ offeredAt: 'asc' }, { id: 'asc' }],
      }),
    ])
    return {
      ...view,
      timeline,
      offers: offers.map(
        (o): DeliveryOfferView => ({
          id: o.id,
          riderId: o.riderId,
          riderName: o.rider.displayName,
          round: o.round,
          status: o.status,
          offeredAt: o.offeredAt.toISOString(),
          expiresAt: o.expiresAt.toISOString(),
          respondedAt: o.respondedAt?.toISOString() ?? null,
          acceptedBy: o.acceptedBy,
        }),
      ),
    }
  }

  // --- shared transitions ----------------------------------------------------

  /**
   * Cancel (rows 16 and 18). The shop may cancel only before pickup (409
   * `CANNOT_CANCEL_AFTER_PICKUP`); staff at any time while the request is
   * live. A request already cancelled, or a retry under the same key, is
   * answered as done. The live task, if any, is cancelled in the same
   * transaction and its open offers are withdrawn.
   */
  private async cancel(id: string, actor: DeliveryActor, rawReason: string, key: string) {
    const reason = rawReason.trim()
    let told: { runRider: string | null; offered: string[] } | null = null
    await this.prisma.$transaction(async (tx) => {
      const req = await lockRequest(tx, id)
      if (await wasApplied(tx, id, key)) return
      if (req.status === DeliveryRequestStatus.CANCELLED) return
      if (!isLiveRequest(req.status)) throw deliveryError(409, 'REQUEST_FINISHED', 'The request is already finished')
      const task = await liveTask(tx, id)
      const shop = actor.kind === DeliveryActorKind.BUSINESS
      const beforePickup = !task || PRE_PICKUP_TASK_STATUSES.includes(task.status)
      // A failed attempt (rider picked it up and could not deliver) is past pickup too.
      const failedAttempt = !task && req.status === DeliveryRequestStatus.ACTIVE
      if (shop && (!beforePickup || failedAttempt)) {
        throw deliveryError(409, 'CANNOT_CANCEL_AFTER_PICKUP', 'After pickup, call Hawaleak staff to cancel')
      }
      const now = new Date()
      if (task) {
        const res = await tx.deliveryTask.updateMany({
          where: { id: task.id, status: task.status, version: task.version },
          data: { status: DeliveryTaskStatus.CANCELLED, cancelReason: reason, version: { increment: 1 } },
        })
        if (res.count === 0) throw deliveryError(409, 'REQUEST_CHANGED', 'The request changed; reload and try again')
        await tx.deliveryStatusHistory.create({
          data: { taskId: task.id, from: task.status, to: DeliveryTaskStatus.CANCELLED, actorId: actor.userId, actorKind: actor.kind, note: reason },
        })
      }
      const open = await tx.deliveryOffer.findMany({ where: { requestId: id, status: DeliveryOfferStatus.OFFERED }, select: { riderId: true } })
      await tx.deliveryOffer.updateMany({
        where: { requestId: id, status: DeliveryOfferStatus.OFFERED },
        data: { status: DeliveryOfferStatus.WITHDRAWN, respondedAt: now },
      })
      told = { runRider: task?.riderId ?? null, offered: open.map((o) => o.riderId) }
      await moveRequest(tx, req, DeliveryRequestStatus.CANCELLED, actor, {
        action: 'delivery_request.cancelled',
        note: reason,
        reason,
        key,
        data: { cancelledAt: now, cancelReason: reason, cancelledByKind: actor.kind },
        after: task ? { taskId: task.id, taskStatus: task.status } : undefined,
      })
    })
    // After the commit: the rider on the run, and riders whose open offer was withdrawn (ADR-029).
    const push = this.push
    const who = told as { runRider: string | null; offered: string[] } | null
    if (push && who) {
      if (who.runRider) afterCommit(this.log, () => push.sendToRiders([who.runRider as string], { id: 'delivery.request.cancelled', params: { requestId: id } }))
      if (who.offered.length) afterCommit(this.log, () => push.sendToRiders(who.offered, { id: 'delivery.offer.cancelled', params: { requestId: id } }))
    }
  }

  /** Inserts the request, its first event and the audit row; a lost idempotency race becomes a replay. */
  private async insert(
    userId: string,
    key: string | null,
    hash: string,
    data: Prisma.DeliveryRequestUncheckedCreateInput,
    actor: DeliveryActor,
  ): Promise<CreateResult> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.deliveryRequest.create({ data, include: REQUEST_INCLUDE })
        await recordEvent(tx, created.id, null, DeliveryRequestStatus.PENDING, actor, {
          action: 'delivery_request.created',
          after: { source: created.source, pickupPlaceId: created.pickupPlaceId, feeGrossPiasters: created.feeGrossPiasters },
        })
        return created
      })
      return { data: this.businessView(row), created: true }
    } catch (e) {
      if (key && isUniqueViolation(e)) {
        const prior = await this.findByKey(userId, key)
        if (prior) return this.replayOrClash(prior, hash)
      }
      throw e
    }
  }

  private findByKey(userId: string, key: string) {
    return this.prisma.deliveryRequest.findUnique({
      where: { requesterUserId_idempotencyKey: { requesterUserId: userId, idempotencyKey: key } },
      include: REQUEST_INCLUDE,
    })
  }

  /** The same key and body returns the first response (200); the same key with another body is 409 DUPLICATE_REQUEST. */
  private replayOrClash(prior: RequestRow, hash: string): CreateResult {
    if (prior.idempotencyHash !== hash) {
      throw deliveryError(409, 'DUPLICATE_REQUEST', 'This Idempotency-Key was already used with a different request')
    }
    return { data: this.businessView(prior), created: false }
  }

  // --- views -----------------------------------------------------------------

  private normalize(dto: { dropoff: BusinessDeliveryCreateDto['dropoff']; recipient: BusinessDeliveryCreateDto['recipient']; cargo: BusinessDeliveryCreateDto['cargo'] }) {
    const phone = normalizePhone(dto.recipient.phone)
    return {
      dropoff: dto.dropoff,
      recipient: { name: dto.recipient.name, phone },
      cargo: { description: dto.cargo.description, sizeClass: dto.cargo.sizeClass ?? 'SMALL' },
      columns: {
        dropoffLabel: dto.dropoff.label,
        dropoffLat: dto.dropoff.lat,
        dropoffLng: dto.dropoff.lng,
        dropoffAddressText: dto.dropoff.addressText ?? null,
        dropoffNote: dto.dropoff.note ?? null,
        recipientName: dto.recipient.name,
        recipientPhone: phone,
        cargoDescription: dto.cargo.description,
        sizeClass: dto.cargo.sizeClass ?? ('SMALL' as const),
      },
    }
  }

  /** A branch-limited member sees only their branches; a named branch outside the limit matches nothing. */
  private placeScope(limit: readonly string[], wanted?: string): Prisma.DeliveryRequestWhereInput {
    if (limit.length) {
      const allowed = wanted ? limit.filter((p) => p === wanted) : [...limit]
      return { requesterPlaceId: { in: allowed } }
    }
    return wanted ? { requesterPlaceId: wanted } : {}
  }

  private dateRange(from?: string, to?: string): Prisma.DeliveryRequestWhereInput {
    if (!from && !to) return {}
    const day = (iso: string, plusDay: boolean) => {
      const d = new Date(iso)
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        d.setUTCHours(0, 0, 0, 0)
        if (plusDay) d.setUTCDate(d.getUTCDate() + 1)
      }
      return d
    }
    return { createdAt: { ...(from ? { gte: day(from, false) } : {}), ...(to ? { lt: day(to, true) } : {}) } }
  }

  private async withTimeline(view: DeliveryRequestView, id: string, staff: boolean): Promise<DeliveryRequestView> {
    return { ...view, timeline: await this.timeline(id, staff) }
  }

  private async timeline(id: string, staff: boolean): Promise<DeliveryTimelineEntry[]> {
    const events = await this.prisma.deliveryRequestEvent.findMany({ where: { requestId: id }, orderBy: [{ at: 'asc' }, { id: 'asc' }] })
    return events.map((e) => ({
      at: e.at.toISOString(),
      action: e.action,
      from: e.from,
      to: e.to,
      actorKind: e.actorKind,
      // Staff notes (the override reason, "rider agreed by phone") stay with staff; the shop sees its own.
      note: staff || e.actorKind === DeliveryActorKind.BUSINESS ? e.note : null,
    }))
  }

  private baseView(r: RequestRow): Omit<DeliveryRequestView, 'rider'> {
    return {
      id: r.id,
      source: r.source,
      status: r.status,
      version: r.version,
      requesterBusinessId: r.requesterBusinessId,
      requesterPlaceId: r.requesterPlaceId,
      pickup: { placeId: r.pickupPlaceId, label: r.pickupLabel, lat: r.pickupLat, lng: r.pickupLng, phone: r.pickupPhone },
      dropoff: { label: r.dropoffLabel, lat: r.dropoffLat, lng: r.dropoffLng, addressText: r.dropoffAddressText, note: r.dropoffNote },
      recipient: r.recipientMaskedAt ? null : { name: r.recipientName, phone: r.recipientPhone },
      cargo: { description: r.cargoDescription, sizeClass: r.sizeClass },
      feeGrossPiasters: r.feeGrossPiasters,
      goodsCashPiasters: r.goodsCashPiasters,
      cashToCollectPiasters: r.cashToCollectPiasters,
      feePayer: r.feePayer,
      pricingRuleId: r.pricingRuleId,
      createdAt: r.createdAt.toISOString(),
      cancelledAt: r.cancelledAt?.toISOString() ?? null,
      cancelReason: r.cancelReason,
    }
  }

  private heldTask(r: RequestRow) {
    const t = r.tasks[0]
    return t && t.rider && !ENDED_TASK.includes(t.status) ? t : null
  }

  /** The shop's view: the rider's first name only, no phone, no staff-only notes. */
  businessView(r: RequestRow): DeliveryRequestView {
    const t = this.heldTask(r)
    return { ...this.baseView(r), rider: t?.rider ? { firstName: t.rider.displayName.trim().split(/\s+/)[0] ?? '', vehicleType: null } : null }
  }

  adminView(r: RequestRow): AdminDeliveryRequestView {
    const t = this.heldTask(r)
    const { ...base } = this.baseView(r)
    return {
      ...base,
      requesterUserId: r.requesterUserId,
      rider: t?.rider ?? null,
      taskId: r.tasks[0]?.id ?? null,
      taskStatus: r.tasks[0]?.status ?? null,
    }
  }
}

/** A stable hash of the request body, to tell a retry from a key reused for something else. */
export function hashOf(value: unknown): string {
  return createHash('sha256').update(stableJson(value)).digest('hex')
}

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}
