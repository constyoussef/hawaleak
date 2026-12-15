import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { ChangeSource, Prisma, type PlaceChange } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import type { JwtPayload } from '../auth/jwt-payload'
import { asAttributes, legacyColumnsFrom } from '../categories/attributes'
import {
  isRevertible,
  needsReview,
  type ChangeActor,
  type FieldChange,
  type ScheduleValue,
} from './change-diff'

type Db = Prisma.TransactionClient | PrismaService

/** Why a location change happened and on what evidence (BL2a). */
export interface ChangeMeta {
  reason?: string | null
  approvedById?: string | null
  evidenceId?: string | null
}

const json = (v: unknown) =>
  v === null || v === undefined ? Prisma.DbNull : (v as Prisma.InputJsonValue)

const USER_SELECT = {
  select: { id: true, email: true, phone: true, role: true },
}

/**
 * The place change log (M1.4, ADR-022). Write paths call `record` inside
 * their own transaction; admins read, acknowledge and revert.
 */
@Injectable()
export class ChangesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Log changed fields of one place (no-op when nothing changed). */
  async record(
    db: Db,
    placeId: string,
    actor: ChangeActor,
    changes: FieldChange[],
    meta?: ChangeMeta,
  ) {
    if (changes.length === 0) return
    await db.placeChange.createMany({
      data: changes.map((c) => ({
        placeId,
        actorId: actor.id,
        actorRole: actor.role,
        source: actor.source,
        field: c.field,
        oldValue: json(c.oldValue),
        newValue: json(c.newValue),
        needsReview: needsReview(actor, c.field),
        ...(meta && {
          reason: meta.reason ?? null,
          approvedById: meta.approvedById ?? null,
          evidenceId: meta.evidenceId ?? null,
        }),
      })),
    })
  }

  private shape(row: PlaceChange & Record<string, unknown>) {
    return { ...row, revertible: !row.revertedAt && isRevertible(row.field) }
  }

  /** A place's history, newest first. */
  async forPlace(placeId: string) {
    const exists = await this.prisma.place.findUnique({
      where: { id: placeId },
      select: { id: true },
    })
    if (!exists) throw new NotFoundException(`Place ${placeId} not found`)
    const rows = await this.prisma.placeChange.findMany({
      where: { placeId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 500,
      include: {
        actor: USER_SELECT,
        revertedBy: USER_SELECT,
        reviewedBy: USER_SELECT,
      },
    })
    return { items: rows.map((r) => this.shape(r)) }
  }

  /** Changes across places; `needsReview` for the owner phone queue. */
  async list(q: { needsReview?: boolean; page: number; pageSize: number }) {
    const where: Prisma.PlaceChangeWhereInput =
      q.needsReview === undefined ? {} : { needsReview: q.needsReview }
    const [rows, total] = await Promise.all([
      this.prisma.placeChange.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          actor: USER_SELECT,
          place: {
            select: {
              id: true,
              name: true,
              nameAr: true,
              phone: true,
              whatsapp: true,
            },
          },
        },
      }),
      this.prisma.placeChange.count({ where }),
    ])
    return {
      items: rows.map((r) => this.shape(r)),
      total,
      page: q.page,
      pageSize: q.pageSize,
    }
  }

  /** Mark a change as reviewed (it stays as it is). */
  async ack(id: string, admin: JwtPayload) {
    const change = await this.prisma.placeChange.findUnique({ where: { id } })
    if (!change) throw new NotFoundException(`Change ${id} not found`)
    return this.shape(
      await this.prisma.placeChange.update({
        where: { id },
        data: {
          needsReview: false,
          reviewedAt: new Date(),
          reviewedById: admin.sub,
        },
      }),
    )
  }

  /**
   * Put the field back to the change's old value. Refused (409) when the
   * change was already reverted or the field changed again since. The
   * revert is logged as a new SYSTEM change by the admin.
   */
  async revert(id: string, admin: JwtPayload) {
    return this.prisma.$transaction(async (tx) => {
      const change = await tx.placeChange.findUnique({ where: { id } })
      if (!change) throw new NotFoundException(`Change ${id} not found`)
      if (!isRevertible(change.field))
        throw new BadRequestException(
          `"${change.field}" changes can't be reverted`,
        )
      if (change.revertedAt) throw new ConflictException('Already reverted')
      const later = await tx.placeChange.findFirst({
        where: {
          placeId: change.placeId,
          field: change.field,
          id: { not: change.id },
          createdAt: { gte: change.createdAt },
        },
        select: { id: true },
      })
      if (later) throw new ConflictException('The field changed again since')

      await this.restore(tx, change)
      const now = new Date()
      await this.record(
        tx,
        change.placeId,
        { id: admin.sub, role: admin.role, source: ChangeSource.SYSTEM },
        [
          {
            field: change.field,
            oldValue: change.newValue,
            newValue: change.oldValue,
          },
        ],
      )
      const reviewed = change.needsReview
        ? { needsReview: false, reviewedAt: now, reviewedById: admin.sub }
        : {}
      return this.shape(
        await tx.placeChange.update({
          where: { id },
          data: { revertedAt: now, revertedById: admin.sub, ...reviewed },
        }),
      )
    })
  }

  /** Write a change's old value back to the place. */
  private async restore(tx: Prisma.TransactionClient, change: PlaceChange) {
    const { placeId, field, oldValue } = change
    if (field === 'hours') {
      const s = (oldValue as ScheduleValue | null) ?? {
        weekly: [],
        exceptions: [],
      }
      await tx.placeHours.deleteMany({ where: { placeId } })
      await tx.placeHoursException.deleteMany({ where: { placeId } })
      await tx.placeHours.createMany({
        data: s.weekly.map((r) => ({ ...r, placeId })),
      })
      await tx.placeHoursException.createMany({
        data: s.exceptions.map((e) => ({
          ...e,
          startsOn: new Date(e.startsOn),
          endsOn: new Date(e.endsOn),
          placeId,
        })),
      })
      return
    }
    if (field.startsWith('attributes.')) {
      const place = await tx.place.findUniqueOrThrow({
        where: { id: placeId },
        select: { attributes: true, type: true },
      })
      const attrs = { ...asAttributes(place.attributes) }
      const key = field.slice('attributes.'.length)
      if (oldValue === null) delete attrs[key]
      else attrs[key] = oldValue as never
      await tx.place.update({
        where: { id: placeId },
        data: {
          attributes: attrs as Prisma.InputJsonValue,
          ...legacyColumnsFrom(place.type, attrs),
        },
      })
      return
    }
    // A plain column: the logged JSON is the column's value.
    await tx.place.update({
      where: { id: placeId },
      data: { [field]: oldValue ?? (field === 'images' ? [] : null) },
    })
  }
}
