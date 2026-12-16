import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { DeliveryActorKind, DeliveryRequestStatus, DeliveryTaskStatus, Prisma } from '@prisma/client'
import type {
  DeliveryTaskStatusValue,
  RiderProfileView,
  RiderTaskHistoryEntry,
  RiderTaskView,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import type {
  RiderAvailabilityDto,
  RiderHistoryQueryDto,
  RiderTaskEventDto,
} from './dto/rider-tasks.dto'
import { lockRequest, moveRequest } from './delivery-core'
import { PRE_PICKUP_TASK_STATUSES, RECIPIENT_VISIBLE_TASK_STATUSES } from './delivery-state'
import type { RiderContext } from './rider.guard'
import {
  ACTIVE_STATUSES,
  allowedNext,
  canApply,
  FINISHED_STATUSES,
} from './rider-state-machine'

/** deviceAt may be at most this far ahead of the server clock (clock skew). */
const MAX_FUTURE_MS = 5 * 60_000
/** ... and at most this old (a queue that sat unsent for over a week is junk). */
const MAX_AGE_MS = 7 * 24 * 3_600_000

const TASK_INCLUDE = {
  pickupPlace: {
    select: {
      id: true,
      name: true,
      nameAr: true,
      address: true,
      lat: true,
      lng: true,
      phone: true,
    },
  },
  request: {
    select: {
      id: true,
      feeGrossPiasters: true,
      goodsCashPiasters: true,
      cashToCollectPiasters: true,
      cargoDescription: true,
      sizeClass: true,
      dropoffNote: true,
      recipientName: true,
      recipientPhone: true,
      recipientMaskedAt: true,
    },
  },
} satisfies Prisma.DeliveryTaskInclude

const HISTORY_ORDER = [
  { at: 'asc' },
  { id: 'asc' },
] satisfies Prisma.DeliveryStatusHistoryOrderByWithRelationInput[]

type TaskRow = Prisma.DeliveryTaskGetPayload<{ include: typeof TASK_INCLUDE }>
type HistoryRow = Prisma.DeliveryStatusHistoryGetPayload<object>

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'

@Injectable()
export class RiderTasksService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /rider/me */
  async me(rider: RiderContext): Promise<{ data: RiderProfileView }> {
    const p = await this.prisma.riderProfile.findUniqueOrThrow({
      where: { id: rider.id },
    })
    return { data: this.profile(p) }
  }

  /**
   * PUT /rider/me/availability. Going unavailable while holding an active
   * task is allowed and the task stays assigned: availability only decides
   * who gets future assignments, it is not a release of the current one
   * (§4 releases go through the admin, ASSIGNED → SEARCHING_RIDER), and a
   * rider mid-delivery who toggles off must still be able to finish it.
   */
  async setAvailability(rider: RiderContext, dto: RiderAvailabilityDto) {
    const p = await this.prisma.riderProfile.update({
      where: { id: rider.id },
      data: { available: dto.available, availableChangedAt: new Date() },
    })
    return { data: this.profile(p) }
  }

  /** GET /rider/tasks/active: at most one in P7.0 (`data` is null when idle). */
  async active(rider: RiderContext): Promise<{ data: RiderTaskView | null }> {
    const row = await this.prisma.deliveryTask.findFirst({
      where: { riderId: rider.id, status: { in: ACTIVE_STATUSES } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      include: TASK_INCLUDE,
    })
    return { data: row ? this.view(row) : null }
  }

  /** GET /rider/tasks/:id: only the rider's own; anything else is a 404. */
  async get(rider: RiderContext, id: string): Promise<{ data: RiderTaskView }> {
    return { data: await this.taskView(rider, id, true) }
  }

  /** GET /rider/history: the rider's finished tasks, newest first. */
  async history(rider: RiderContext, q: RiderHistoryQueryDto) {
    const where: Prisma.DeliveryTaskWhereInput = {
      riderId: rider.id,
      status: { in: FINISHED_STATUSES },
    }
    const [rows, total] = await Promise.all([
      this.prisma.deliveryTask.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: TASK_INCLUDE,
      }),
      this.prisma.deliveryTask.count({ where }),
    ])
    return {
      items: rows.map((r) => this.view(r)),
      total,
      page: q.page,
      pageSize: q.pageSize,
    }
  }

  /**
   * POST /rider/tasks/:id/events. See delivery-platform §4 and §6.
   *
   * - Not the rider's task (or unknown): 404, before anything is stored.
   * - Repeated `clientEventId` for the task: the first result again (200
   *   if it was applied, 409 if it was flagged); never applied twice. The
   *   body is the task as it is now, which equals the first body unless
   *   the task moved on in between.
   * - Not an arrow from the current status, or the task changed under us:
   *   a `flagged` history row is stored, nothing else changes, 409 with
   *   the current task.
   * - Otherwise one transaction: optimistic update (status and version
   *   must still match), then the history row.
   */
  async event(rider: RiderContext, taskId: string, dto: RiderTaskEventDto) {
    const deviceAt = this.checkDeviceAt(dto.deviceAt)
    const task = await this.prisma.deliveryTask.findFirst({
      where: { id: taskId, riderId: rider.id },
    })
    if (!task) throw new NotFoundException('Task not found')

    const replay = await this.replay(rider, taskId, dto.clientEventId)
    if (replay) return replay

    const reason = dto.reason?.trim() || null
    if (dto.type === 'FAILED' && !reason)
      throw new BadRequestException('A reason is required for FAILED')

    if (!canApply(task.status, dto.type))
      return this.flag(rider, task, dto, deviceAt, reason)

    try {
      await this.prisma.$transaction(async (tx) => {
        // A task with a request locks the request first (delivery-plan 9.2), so a
        // staff cancel or release cannot interleave with the rider's step.
        const request = task.requestId ? await lockRequest(tx, task.requestId) : null
        const now = new Date()
        const res = await tx.deliveryTask.updateMany({
          where: {
            id: task.id,
            riderId: rider.id,
            status: task.status,
            version: task.version,
          },
          data: {
            status: dto.type as DeliveryTaskStatus,
            version: { increment: 1 },
            ...(dto.type === 'FAILED' ? { failReason: reason } : {}),
            ...(dto.type === 'PICKED_UP' ? { pickedUpAt: now } : {}),
            ...(dto.type === 'DELIVERED' ? { deliveredAt: now } : {}),
          },
        })
        if (res.count === 0) throw new StaleEvent()
        await tx.deliveryStatusHistory.create({
          data: {
            taskId: task.id,
            from: task.status,
            to: dto.type as DeliveryTaskStatus,
            actorId: rider.userId,
            actorKind: DeliveryActorKind.RIDER,
            clientEventId: dto.clientEventId,
            deviceAt,
            note: reason,
          },
        })
        // Row 10: the delivery completes the request (the fee ledger arrives in phase 6).
        if (request && dto.type === 'DELIVERED' && request.status === DeliveryRequestStatus.ACTIVE) {
          await moveRequest(
            tx,
            request,
            DeliveryRequestStatus.COMPLETED,
            { kind: DeliveryActorKind.RIDER, userId: rider.userId },
            { action: 'delivery.completed', after: { taskId: task.id } },
          )
        }
      })
    } catch (e) {
      if (e instanceof StaleEvent)
        return this.flagFresh(rider, taskId, dto, deviceAt, reason)
      // A concurrent request with the same clientEventId won the race.
      if (isUniqueViolation(e))
        return (
          (await this.replay(rider, taskId, dto.clientEventId)) ??
          this.rethrow(e)
        )
      throw e
    }
    return { data: await this.taskView(rider, taskId, true) }
  }

  // --- helpers -------------------------------------------------------------

  private rethrow(e: unknown): never {
    throw e
  }

  private checkDeviceAt(iso: string): Date {
    const d = new Date(iso)
    const now = Date.now()
    if (
      Number.isNaN(d.getTime()) ||
      d.getTime() > now + MAX_FUTURE_MS ||
      d.getTime() < now - MAX_AGE_MS
    ) {
      throw new BadRequestException('deviceAt is not a sensible time')
    }
    return d
  }

  /** The earlier result of this clientEventId, if any. */
  private async replay(
    rider: RiderContext,
    taskId: string,
    clientEventId: string,
  ) {
    const prior = await this.prisma.deliveryStatusHistory.findUnique({
      where: { taskId_clientEventId: { taskId, clientEventId } },
    })
    if (!prior) return null
    const data = await this.taskView(rider, taskId, true)
    if (prior.flagged) throw this.conflict(data)
    return { data }
  }

  /** Store the rejected event, then answer 409 with the task as it is. */
  private async flag(
    rider: RiderContext,
    task: { id: string; status: DeliveryTaskStatus },
    dto: RiderTaskEventDto,
    deviceAt: Date,
    note: string | null,
  ): Promise<never> {
    try {
      await this.prisma.deliveryStatusHistory.create({
        data: {
          taskId: task.id,
          from: task.status,
          to: dto.type as DeliveryTaskStatus,
          actorId: rider.userId,
          actorKind: DeliveryActorKind.RIDER,
          clientEventId: dto.clientEventId,
          deviceAt,
          note,
          flagged: true,
        },
      })
    } catch (e) {
      if (!isUniqueViolation(e)) throw e
      const replay = await this.replay(rider, task.id, dto.clientEventId)
      if (replay) return replay as never
      throw e
    }
    throw this.conflict(await this.taskView(rider, task.id, true))
  }

  /** The task moved between our read and our update: re-read, then flag against the new status. */
  private async flagFresh(
    rider: RiderContext,
    taskId: string,
    dto: RiderTaskEventDto,
    deviceAt: Date,
    note: string | null,
  ): Promise<never> {
    const fresh = await this.prisma.deliveryTask.findFirst({
      where: { id: taskId, riderId: rider.id },
    })
    if (!fresh) throw new NotFoundException('Task not found')
    return this.flag(rider, fresh, dto, deviceAt, note)
  }

  private conflict(task: RiderTaskView) {
    return new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      code: 'EVENT_NOT_APPLICABLE',
      message: 'The task is not in a state that accepts this event',
      data: task,
    })
  }

  private async taskView(
    rider: RiderContext,
    id: string,
    withHistory: boolean,
  ): Promise<RiderTaskView> {
    const row = await this.prisma.deliveryTask.findFirst({
      where: { id, riderId: rider.id },
      include: TASK_INCLUDE,
    })
    if (!row) throw new NotFoundException('Task not found')
    if (!withHistory) return this.view(row)
    const history = await this.prisma.deliveryStatusHistory.findMany({
      where: { taskId: id },
      orderBy: HISTORY_ORDER,
    })
    return this.view(row, history)
  }

  private profile(p: {
    displayName: string
    status: string
    available: boolean
    availableChangedAt: Date | null
    mustChangePassword: boolean
  }): RiderProfileView {
    return {
      displayName: p.displayName,
      status: p.status as RiderProfileView['status'],
      available: p.available,
      availableChangedAt: p.availableChangedAt?.toISOString() ?? null,
      mustChangePassword: p.mustChangePassword,
    }
  }

  /**
   * API v2 additions for a task that has a request. The recipient's name and
   * phone appear only while the task is PICKED_UP or AT_DROPOFF and the data
   * has not been masked (section 11, rule 4).
   */
  private requestPart(t: TaskRow): Pick<RiderTaskView, 'request' | 'recipient' | 'canRelease'> {
    const r = t.request
    if (!r) return {}
    const visible = RECIPIENT_VISIBLE_TASK_STATUSES.includes(t.status) && !r.recipientMaskedAt
    return {
      request: {
        id: r.id,
        feeGrossPiasters: r.feeGrossPiasters,
        goodsCashPiasters: r.goodsCashPiasters,
        cashToCollectPiasters: r.cashToCollectPiasters,
        cargo: { description: r.cargoDescription, sizeClass: r.sizeClass },
        dropoffNote: r.dropoffNote,
      },
      recipient: visible ? { name: r.recipientName, phone: r.recipientPhone } : null,
      canRelease: PRE_PICKUP_TASK_STATUSES.includes(t.status),
    }
  }

  private view(t: TaskRow, history?: HistoryRow[]): RiderTaskView {
    return {
      id: t.id,
      status: t.status as DeliveryTaskStatusValue,
      version: t.version,
      pickup: t.pickupPlace,
      dropoff: { label: t.dropoffLabel, lat: t.dropoffLat, lng: t.dropoffLng },
      failReason: t.failReason,
      cancelReason: t.cancelReason,
      allowedNext: allowedNext(t.status),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      ...(t.request ? this.requestPart(t) : {}),
      ...(history
        ? {
            history: history.map(
              (h): RiderTaskHistoryEntry => ({
                from: h.from as DeliveryTaskStatusValue | null,
                to: h.to as DeliveryTaskStatusValue,
                actorKind: h.actorKind,
                at: h.at.toISOString(),
                deviceAt: h.deviceAt?.toISOString() ?? null,
                note: h.note,
                flagged: h.flagged,
              }),
            ),
          }
        : {}),
    }
  }
}

/** Internal: the optimistic update matched no row. */
class StaleEvent extends Error {}
