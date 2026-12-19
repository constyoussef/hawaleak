import { ConflictException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import { Prisma, RiderStatus, UserRole } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import type { AdminRiderView } from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { normalizePhone } from '../auth/phone'
import { SessionsService } from '../auth/sessions.service'
import { audit } from '../business/memberships'
import { afterCommit, PushService } from '../push/push.service'
import type { AdminRiderCreateDto, AdminRiderListQueryDto } from './dto/admin-riders.dto'
import { generateOneTimePassword } from './one-time-password'
import { ACTIVE_STATUSES } from './rider-state-machine'
import { RidersService } from './riders.service'

/** Same cost as rider login's dummy hash, so timing stays uniform. */
const BCRYPT_COST = 10

type ProfileRow = Prisma.RiderProfileGetPayload<{ include: { user: { select: { phone: true } } } }>

const INCLUDE = { user: { select: { phone: true } } } satisfies Prisma.RiderProfileInclude

/**
 * Admin side of riders (P7.0.4): create, list, activate, suspend and reset
 * the password. Every action writes an AuditEvent. The one-time password
 * is returned once by `create` and `resetPassword`; it is never stored in
 * plain text, never put in an audit row and never logged.
 */
@Injectable()
export class AdminRidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly riders: RidersService,
    @Optional() private readonly push?: PushService,
  ) {}

  private readonly log = new Logger('AdminRiders')

  /** GET /platform/riders */
  async list(q: AdminRiderListQueryDto) {
    const where: Prisma.RiderProfileWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.available !== undefined ? { available: q.available } : {}),
    }
    const [rows, total] = await Promise.all([
      this.prisma.riderProfile.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.riderProfile.count({ where }),
    ])
    return { items: await this.views(rows), total, page: q.page, pageSize: q.pageSize }
  }

  /**
   * POST /platform/riders. A new account is made for the rider: any
   * existing account on that phone (staff, owner or plain user) is refused
   * with 409, so a person's own password is never replaced and a staff or
   * owner account never gains a delivery profile. Created ACTIVE, because
   * the admin creating the rider is the vetting step, and so the
   * one-time password works at once; `mustChangePassword` is on.
   */
  async create(dto: AdminRiderCreateDto, actorId: string) {
    const phone = normalizePhone(dto.phone)
    if (await this.prisma.user.findUnique({ where: { phone }, select: { id: true } })) {
      throw this.phoneInUse()
    }
    const oneTimePassword = generateOneTimePassword()
    const password = await bcrypt.hash(oneTimePassword, BCRYPT_COST)
    let profile: ProfileRow
    try {
      profile = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { phone, password, role: UserRole.USER }, select: { id: true } })
        const created = await tx.riderProfile.create({
          data: {
            userId: user.id,
            displayName: dto.displayName.trim(),
            status: RiderStatus.ACTIVE,
            mustChangePassword: true,
            createdById: actorId,
          },
          include: INCLUDE,
        })
        await audit(tx, { id: actorId, domain: 'platform' }, 'rider.created', { type: 'RiderProfile', id: created.id }, {
          after: { status: RiderStatus.ACTIVE, displayName: created.displayName, userId: user.id },
        })
        return created
      })
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw this.phoneInUse()
      throw e
    }
    return { data: { rider: (await this.views([profile]))[0], oneTimePassword } }
  }

  /** POST /platform/riders/:id/activate: PENDING or SUSPENDED to ACTIVE; repeating it changes nothing. */
  async activate(id: string, actorId: string) {
    const profile = await this.find(id)
    if (profile.deletedAt || profile.status === RiderStatus.DELETED) {
      throw this.riderDeleted()
    }
    if (profile.status !== RiderStatus.ACTIVE) {
      await this.prisma.$transaction(async (tx) => {
        await tx.riderProfile.update({ where: { id }, data: { status: RiderStatus.ACTIVE } })
        await audit(tx, { id: actorId, domain: 'platform' }, 'rider.activated', { type: 'RiderProfile', id }, {
          before: { status: profile.status },
          after: { status: RiderStatus.ACTIVE },
        })
      })
      // A first approval (PENDING to ACTIVE) tells the rider; a re-activation after a suspension does not.
      const push = this.push
      if (push && profile.status === RiderStatus.PENDING) {
        afterCommit(this.log, () => push.sendToUser(profile.userId, 'delivery', { id: 'delivery.rider.approved' }))
      }
    }
    return { data: await this.view(id) }
  }

  /** POST /platform/riders/:id/suspend: RidersService.suspend (audited, ends every session). */
  async suspend(id: string, actorId: string, reason?: string) {
    await this.riders.suspend(id, actorId, reason?.trim() || undefined)
    return { data: await this.view(id) }
  }

  /**
   * POST /platform/riders/:id/reset-password: a new one-time password
   * (shown once), `mustChangePassword` on, every session ended. Works in any status.
   */
  async resetPassword(id: string, actorId: string) {
    const profile = await this.find(id)
    if (profile.deletedAt || profile.status === RiderStatus.DELETED) {
      throw this.riderDeleted()
    }
    const oneTimePassword = generateOneTimePassword()
    const password = await bcrypt.hash(oneTimePassword, BCRYPT_COST)
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: profile.userId }, data: { password } })
      await tx.riderProfile.update({ where: { id }, data: { mustChangePassword: true } })
      await audit(tx, { id: actorId, domain: 'platform' }, 'rider.password_reset', { type: 'RiderProfile', id }, {
        before: { mustChangePassword: profile.mustChangePassword },
        after: { mustChangePassword: true },
      })
    })
    await this.sessions.revokeAll(profile.userId, 'rider_password_reset')
    return { data: { rider: await this.view(id), oneTimePassword } }
  }

  // --- helpers -------------------------------------------------------------

  private phoneInUse() {
    return new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      code: 'PHONE_IN_USE',
      message: 'An account with this phone number already exists',
    })
  }

  private riderDeleted() {
    return new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      code: 'RIDER_DELETED',
      message: 'This rider account was deleted',
    })
  }

  private async find(id: string): Promise<ProfileRow> {
    const p = await this.prisma.riderProfile.findUnique({ where: { id }, include: INCLUDE })
    if (!p) throw new NotFoundException('Rider not found')
    return p
  }

  private async view(id: string): Promise<AdminRiderView> {
    return (await this.views([await this.find(id)]))[0]
  }

  private async views(rows: ProfileRow[]): Promise<AdminRiderView[]> {
    const active = rows.length
      ? await this.prisma.deliveryTask.findMany({
          where: { riderId: { in: rows.map((r) => r.id) }, status: { in: ACTIVE_STATUSES } },
          select: { id: true, riderId: true },
          orderBy: { updatedAt: 'desc' },
        })
      : []
    return rows.map((r) => ({
      id: r.id,
      displayName: r.displayName,
      phone: r.user.phone,
      status: r.status,
      available: r.available,
      availableChangedAt: r.availableChangedAt?.toISOString() ?? null,
      mustChangePassword: r.mustChangePassword,
      activeTaskId: active.find((t) => t.riderId === r.id)?.id ?? null,
      createdAt: r.createdAt.toISOString(),
    }))
  }
}
