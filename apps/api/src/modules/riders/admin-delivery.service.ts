import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { DeliveryActorKind, DeliveryRequestStatus, DeliveryTaskSource, DeliveryTaskStatus, Prisma, RiderStatus } from '@prisma/client'
import type { AdminTaskDetail, AdminTaskErrorCode, AdminTaskHistoryEntry, AdminTaskView, DeliveryTaskStatusValue } from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { audit } from '../business/memberships'
import type {
  AdminTaskCancelDto,
  AdminTaskCreateDto,
  AdminTaskListQueryDto,
  AdminTaskReturnedDto,
} from './dto/admin-delivery.dto'
import { syncRequestWithTask } from './delivery-core'
import { ACTIVE_STATUSES, ADMIN_CANCELLABLE_STATUSES } from './rider-state-machine'

const INCLUDE = {
  pickupPlace: { select: { id: true, name: true, nameAr: true } },
  rider: { select: { id: true, displayName: true } },
} satisfies Prisma.DeliveryTaskInclude

type TaskRow = Prisma.DeliveryTaskGetPayload<{ include: typeof INCLUDE }>
type Tx = Prisma.TransactionClient

/** The task changed between the admin's read and the update (or is in another status). */
class StaleTask extends Error {}

/**
 * Admin side of delivery tasks (P7.0.4): create, list, assign, cancel and
 * mark returned. Every status change is one transaction: an optimistic
 * update (status and version must still match), a history row with
 * `actorKind ADMIN`, and an AuditEvent. Manual only: no offers or timeouts.
 */
@Injectable()
export class AdminDeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /platform/delivery/tasks */
  async list(q: AdminTaskListQueryDto) {
    const created: Prisma.DateTimeFilter = {}
    if (q.from) created.gte = this.dayStart(q.from)
    if (q.to) created.lt = this.dayEnd(q.to)
    const where: Prisma.DeliveryTaskWhereInput = {
      ...(q.status ? { status: q.status as DeliveryTaskStatus } : {}),
      ...(q.riderId ? { riderId: q.riderId } : {}),
      ...(q.from || q.to ? { createdAt: created } : {}),
    }
    const [rows, total] = await Promise.all([
      this.prisma.deliveryTask.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.deliveryTask.count({ where }),
    ])
    return { items: rows.map((r) => this.view(r)), total, page: q.page, pageSize: q.pageSize }
  }

  /** GET /platform/delivery/tasks/:id: the task with every history row, flagged ones included. */
  async get(id: string): Promise<{ data: AdminTaskDetail }> {
    return { data: await this.detail(id) }
  }

  /**
   * POST /platform/delivery/tasks. The task starts in SEARCHING_RIDER:
   * §4's CREATED → SEARCHING_RIDER step is automatic once an order is
   * accepted, and with no orders in P7.0 there is nothing to wait for, so
   * an admin task is open for assignment at once (one history row, from null).
   */
  async create(dto: AdminTaskCreateDto, actorId: string) {
    const place = await this.prisma.place.findUnique({ where: { id: dto.pickupPlaceId }, select: { id: true } })
    if (!place) throw new BadRequestException('Pickup place not found')
    const id = await this.prisma.$transaction(async (tx) => {
      const task = await tx.deliveryTask.create({
        data: {
          source: DeliveryTaskSource.ADMIN,
          pickupPlaceId: place.id,
          dropoffLabel: dto.dropoffLabel,
          dropoffLat: dto.dropoffLat,
          dropoffLng: dto.dropoffLng,
          status: DeliveryTaskStatus.SEARCHING_RIDER,
          createdById: actorId,
        },
        select: { id: true },
      })
      await tx.deliveryStatusHistory.create({
        data: { taskId: task.id, from: null, to: DeliveryTaskStatus.SEARCHING_RIDER, actorId, actorKind: DeliveryActorKind.ADMIN },
      })
      await audit(tx, { id: actorId, domain: 'platform' }, 'delivery_task.created', { type: 'DeliveryTask', id: task.id }, {
        after: {
          status: DeliveryTaskStatus.SEARCHING_RIDER,
          pickupPlaceId: place.id,
          dropoffLabel: dto.dropoffLabel,
          dropoffLat: dto.dropoffLat,
          dropoffLng: dto.dropoffLng,
        },
      })
      return task.id
    })
    return { data: await this.detail(id) }
  }

  /**
   * POST /platform/delivery/tasks/:id/assign. The task must be
   * SEARCHING_RIDER; the rider ACTIVE, available and holding no active
   * task (P7.0 allows one). The rider row is locked for the transaction, so
   * two assignments to one rider cannot both pass the "no active task" check.
   */
  async assign(id: string, riderId: string, actorId: string) {
    const task = await this.findRow(id)
    if (task.status !== DeliveryTaskStatus.SEARCHING_RIDER) {
      throw this.conflict('TASK_NOT_ASSIGNABLE', 'Only a task that is searching for a rider can be assigned')
    }
    const exists = await this.prisma.riderProfile.findUnique({ where: { id: riderId }, select: { id: true } })
    if (!exists) throw new NotFoundException('Rider not found')
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT id FROM "RiderProfile" WHERE id = ${riderId} FOR UPDATE`
        const rider = await tx.riderProfile.findUniqueOrThrow({ where: { id: riderId } })
        if (rider.status !== RiderStatus.ACTIVE || !rider.available) {
          throw this.conflict('RIDER_NOT_AVAILABLE', 'The rider is not active and available')
        }
        const busy = await tx.deliveryTask.count({ where: { riderId, status: { in: ACTIVE_STATUSES } } })
        if (busy > 0) throw this.conflict('RIDER_BUSY', 'The rider already has an active task')
        await this.move(tx, task, DeliveryTaskStatus.ASSIGNED, actorId, {
          data: { riderId },
          action: 'delivery_task.assigned',
          after: { riderId },
        })
      })
    } catch (e) {
      if (e instanceof StaleTask) throw this.conflict('TASK_CHANGED', 'The task changed; reload and try again')
      throw e
    }
    return { data: await this.detail(id) }
  }

  /**
   * POST /platform/delivery/tasks/:id/cancel. From any unfinished status
   * (see ADMIN_CANCELLABLE_STATUSES); a reason is always required, and
   * after PICKED_UP it is what makes the cancellation reviewable.
   */
  async cancel(id: string, dto: AdminTaskCancelDto, actorId: string) {
    const task = await this.findRow(id)
    if (!ADMIN_CANCELLABLE_STATUSES.includes(task.status)) {
      throw this.conflict('TASK_FINISHED', 'The task is already finished')
    }
    const reason = dto.reason.trim()
    await this.apply(task, DeliveryTaskStatus.CANCELLED, actorId, {
      data: { cancelReason: reason },
      action: 'delivery_task.cancelled',
      note: reason,
      reason,
    })
    return { data: await this.detail(id) }
  }

  /** POST /platform/delivery/tasks/:id/returned: FAILED to RETURNED (the item is back at the branch). */
  async returned(id: string, dto: AdminTaskReturnedDto, actorId: string) {
    const task = await this.findRow(id)
    if (task.status !== DeliveryTaskStatus.FAILED) {
      throw this.conflict('TASK_NOT_FAILED', 'Only a failed task can be marked returned')
    }
    const note = dto.note?.trim() || null
    await this.apply(task, DeliveryTaskStatus.RETURNED, actorId, {
      action: 'delivery_task.returned',
      note,
      reason: note ?? undefined,
    })
    return { data: await this.detail(id) }
  }

  // --- helpers -------------------------------------------------------------

  private async apply(
    task: TaskRow,
    to: DeliveryTaskStatus,
    actorId: string,
    opts: { data?: Prisma.DeliveryTaskUncheckedUpdateManyInput; action: string; note?: string | null; reason?: string },
  ) {
    try {
      await this.prisma.$transaction(async (tx) => {
        // A task made from a delivery request takes the request with it. The request
        // is locked first (delivery-plan 9.2: request, then rider, then the rest).
        if (task.requestId && to === DeliveryTaskStatus.CANCELLED) {
          await syncRequestWithTask(tx, task.requestId, DeliveryRequestStatus.CANCELLED, { kind: DeliveryActorKind.ADMIN, userId: actorId }, {
            action: 'delivery_request.cancelled',
            note: opts.note,
            reason: opts.reason,
            data: { cancelledAt: new Date(), cancelReason: opts.reason ?? null, cancelledByKind: DeliveryActorKind.ADMIN },
          })
        } else if (task.requestId && to === DeliveryTaskStatus.RETURNED) {
          await syncRequestWithTask(tx, task.requestId, DeliveryRequestStatus.FAILED_RETURNED, { kind: DeliveryActorKind.ADMIN, userId: actorId }, {
            action: 'delivery.returned',
            note: opts.note,
          })
        }
        await this.move(tx, task, to, actorId, opts)
      })
    } catch (e) {
      if (e instanceof StaleTask) throw this.conflict('TASK_CHANGED', 'The task changed; reload and try again')
      throw e
    }
  }

  /** The shared transition: optimistic update, history row (ADMIN), audit event. */
  private async move(
    tx: Tx,
    task: TaskRow,
    to: DeliveryTaskStatus,
    actorId: string,
    opts: { data?: Prisma.DeliveryTaskUncheckedUpdateManyInput; action: string; note?: string | null; reason?: string; after?: object },
  ) {
    const res = await tx.deliveryTask.updateMany({
      where: { id: task.id, status: task.status, version: task.version },
      data: { ...opts.data, status: to, version: { increment: 1 } },
    })
    if (res.count === 0) throw new StaleTask()
    await tx.deliveryStatusHistory.create({
      data: { taskId: task.id, from: task.status, to, actorId, actorKind: DeliveryActorKind.ADMIN, note: opts.note ?? null },
    })
    await audit(tx, { id: actorId, domain: 'platform' }, opts.action, { type: 'DeliveryTask', id: task.id }, {
      before: { status: task.status },
      after: { status: to, ...opts.after },
      reason: opts.reason,
    })
  }

  private conflict(code: AdminTaskErrorCode, message: string) {
    return new ConflictException({ statusCode: 409, error: 'Conflict', code, message })
  }

  private dayStart(iso: string) {
    const d = new Date(iso)
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) d.setUTCHours(0, 0, 0, 0)
    return d
  }

  /** A bare date means the whole day; a full timestamp is taken as given. */
  private dayEnd(iso: string) {
    const d = new Date(iso)
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) d.setUTCDate(d.getUTCDate() + 1)
    return d
  }

  private async findRow(id: string): Promise<TaskRow> {
    const row = await this.prisma.deliveryTask.findUnique({ where: { id }, include: INCLUDE })
    if (!row) throw new NotFoundException('Task not found')
    return row
  }

  private async detail(id: string): Promise<AdminTaskDetail> {
    const row = await this.findRow(id)
    const history = await this.prisma.deliveryStatusHistory.findMany({
      where: { taskId: id },
      orderBy: [{ at: 'asc' }, { id: 'asc' }],
    })
    return {
      ...this.view(row),
      history: history.map(
        (h): AdminTaskHistoryEntry => ({
          id: h.id,
          from: h.from as DeliveryTaskStatusValue | null,
          to: h.to as DeliveryTaskStatusValue,
          actorKind: h.actorKind,
          actorId: h.actorId,
          at: h.at.toISOString(),
          deviceAt: h.deviceAt?.toISOString() ?? null,
          note: h.note,
          flagged: h.flagged,
        }),
      ),
    }
  }

  private view(t: TaskRow): AdminTaskView {
    return {
      id: t.id,
      source: t.source,
      status: t.status as DeliveryTaskStatusValue,
      version: t.version,
      pickup: t.pickupPlace,
      dropoff: { label: t.dropoffLabel, lat: t.dropoffLat, lng: t.dropoffLng },
      rider: t.rider,
      failReason: t.failReason,
      cancelReason: t.cancelReason,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }
  }
}
