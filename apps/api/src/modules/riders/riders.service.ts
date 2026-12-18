import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { RiderStatus } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { PrismaService } from '../../prisma.service'
import type { ClientContext } from '../auth/client-context'
import { normalizePhone } from '../auth/phone'
import { SessionsService } from '../auth/sessions.service'
import { audit } from '../business/memberships'
import type { RiderLoginDto, RiderPasswordDto } from './dto/rider-auth.dto'
import type { RiderContext } from './rider.guard'

/** Compared against when no rider matches, so timing doesn't reveal it. */
const DUMMY_HASH = bcrypt.hashSync('hawaleak-dummy-password', 10)

@Injectable()
export class RidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
  ) {}

  /**
   * POST /rider/auth/login. Only an ACTIVE rider gets in. Unknown phone,
   * wrong password, a plain account with no rider profile, a PENDING or a
   * SUSPENDED rider all give the same 401 'Invalid credentials', and the
   * password is always compared first (DUMMY_HASH when there is no account),
   * so neither the message nor the timing says whether a rider exists or is
   * suspended. (Owner login's separate 403 for a wrong role is not copied:
   * it tells a caller with a valid password what the account is.)
   *
   * The audience is `delivery` whatever the client sent: it is set here, so
   * no other sign-in can mint a delivery token.
   */
  async login(dto: RiderLoginDto, client: ClientContext) {
    const phone = normalizePhone(dto.phone)
    const user = await this.prisma.user.findUnique({ where: { phone }, include: { riderProfile: true } })
    const ok = (await bcrypt.compare(dto.password, user?.password ?? DUMMY_HASH)) && !!user?.password
    const profile = user?.riderProfile
    if (!user || user.deletedAt || !ok || !profile || profile.deletedAt || profile.status !== RiderStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid credentials')
    }
    const tokens = await this.sessions.start(
      { id: user.id, role: user.role, email: user.email, phone: user.phone },
      'rider',
      { ...client, audience: 'delivery' },
    )
    return {
      data: {
        ...tokens,
        user: { id: user.id, role: user.role, email: user.email ?? null, phone: user.phone ?? null },
        mustChangePassword: profile.mustChangePassword,
      },
    }
  }

  /**
   * POST /rider/auth/password: the rider sets their own password, which
   * clears `mustChangePassword`. Their other sessions end; this one stays.
   */
  async changePassword(rider: RiderContext, dto: RiderPasswordDto, sessionId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: rider.userId }, select: { password: true } })
    if (!user || !user.password || !(await bcrypt.compare(dto.currentPassword, user.password))) {
      throw new BadRequestException('Current password is wrong')
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('New password must be different')
    }
    const password = await bcrypt.hash(dto.newPassword, 10)
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: rider.userId }, data: { password } })
      await tx.riderProfile.update({ where: { id: rider.id }, data: { mustChangePassword: false } })
      await audit(tx, { id: rider.userId, domain: 'platform' }, 'rider.password_changed', { type: 'RiderProfile', id: rider.id }, {
        before: { mustChangePassword: rider.mustChangePassword },
        after: { mustChangePassword: false },
      })
    })
    await this.sessions.revokeOthers(rider.userId, sessionId, 'password_changed')
    return { data: { mustChangePassword: false } }
  }

  /**
   * Suspend a rider (`riderId` is the RiderProfile id) and end all their
   * sessions at once. Audited like other admin actions. Safe to repeat: it
   * revokes again, which also finishes a run that failed half-way. Even
   * before the revoke lands, RiderGuard refuses a suspended rider on the
   * next call. The admin route comes in P7.0.4.
   */
  async suspend(riderId: string, actorId: string, reason?: string) {
    const profile = await this.prisma.riderProfile.findUnique({ where: { id: riderId } })
    if (!profile) throw new NotFoundException('Rider not found')
    if (profile.deletedAt || profile.status === RiderStatus.DELETED) {
      throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'RIDER_DELETED', message: 'This rider account was deleted' })
    }
    if (profile.status !== RiderStatus.SUSPENDED) {
      await this.prisma.$transaction(async (tx) => {
        await tx.riderProfile.update({ where: { id: riderId }, data: { status: RiderStatus.SUSPENDED } })
        await audit(tx, { id: actorId, domain: 'platform' }, 'rider.suspended', { type: 'RiderProfile', id: riderId }, {
          before: { status: profile.status },
          after: { status: RiderStatus.SUSPENDED },
          reason,
        })
      })
    }
    const revoked = await this.sessions.revokeAll(profile.userId, 'rider_suspended')
    return { data: { status: RiderStatus.SUSPENDED, sessionsRevoked: revoked } }
  }
}
