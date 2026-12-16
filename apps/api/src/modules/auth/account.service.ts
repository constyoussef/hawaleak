import {
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { BusinessRole, BusinessStatus, ClaimStatus, MembershipStatus, TransferStatus, UserRole } from '@prisma/client';
import type { AccountDeleted, PasswordChanged } from '@hawaleak/types';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma.service';
import { aiEnabled } from '../ai/ai-enabled.guard';
import { AiGatewayService } from '../ai/ai-gateway.service';
import { audit, lockBusiness } from '../business/memberships';
import type { ChangePasswordDto, DeleteAccountDto } from './dto/account.dto';
import type { JwtPayload } from './jwt-payload';
import { STAFF_ROLES } from './permissions';
import { SessionsService } from './sessions.service';

/** An error body clients can switch on: `{ statusCode, code, message, ...extra }`. */
function coded(status: number, code: string, message: string, extra: object = {}) {
  return new HttpException({ statusCode: status, code, message, ...extra }, status);
}

const OPEN_CLAIMS = [ClaimStatus.PENDING, ClaimStatus.UNDER_REVIEW, ClaimStatus.MORE_INFO_REQUIRED];
const OPEN_TRANSFERS = [TransferStatus.REQUESTED, TransferStatus.ACCEPTED, TransferStatus.DISPUTED];
const LIVE_MEMBERSHIP = [MembershipStatus.ACTIVE, MembershipStatus.SUSPENDED, MembershipStatus.INVITED];

/**
 * The signed-in person's own account (ADR-062): change password, delete the
 * account. Phone-and-password accounts only; staff are refused.
 */
@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly ai: AiGatewayService,
  ) {}

  /** The account behind a request, refused when gone, deleted or internal. */
  private async account(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, password: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new UnauthorizedException('Session ended');
    if (STAFF_ROLES.includes(user.role)) {
      throw coded(403, 'INTERNAL_ACCOUNT', 'Staff accounts are managed by an administrator');
    }
    return user;
  }

  private async checkPassword(plain: string, hash: string) {
    // A wrong password is 400, never 401: clients read a 401 as "session over".
    if (!(await bcrypt.compare(plain, hash))) throw coded(400, 'INVALID_PASSWORD', 'Password is wrong');
  }

  /**
   * POST /account/password. Needs the current password; the new one must
   * differ. Every other session ends (their refresh tokens with them); the
   * current session keeps its tokens, so the device stays signed in.
   */
  async changePassword(auth: JwtPayload, dto: ChangePasswordDto): Promise<{ data: PasswordChanged }> {
    const user = await this.account(auth.sub);
    await this.checkPassword(dto.currentPassword, user.password);
    if (dto.newPassword === dto.currentPassword) {
      throw coded(400, 'PASSWORD_UNCHANGED', 'The new password must be different');
    }
    const password = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { password } });
      await audit(tx, { id: user.id, domain: 'business' }, 'user.password_changed', { type: 'User', id: user.id }, {});
    });
    // A token from before P1.1 has no session to keep: everything ends.
    const sessionsRevoked = auth.sid
      ? await this.sessions.revokeOthers(user.id, auth.sid, 'password_changed')
      : await this.sessions.revokeAll(user.id, 'password_changed');
    return { data: { sessionsRevoked } };
  }

  /**
   * POST /account/delete: real, immediate, in one transaction.
   * - Refused for staff (403 INTERNAL_ACCOUNT), riders (409 RIDER_ACCOUNT) and
   *   the Owner of a business that is not archived (409 SOLE_OWNER).
   * - The row stays as a tombstone: phone, email and the password hash are
   *   gone, so the phone can register again; records that point at the row
   *   (changes, claims, delivery history) keep working without a person.
   */
  async deleteAccount(auth: JwtPayload, dto: DeleteAccountDto): Promise<{ data: AccountDeleted }> {
    const user = await this.account(auth.sub);
    await this.checkPassword(dto.password, user.password);
    if (await this.prisma.riderProfile.findUnique({ where: { userId: user.id }, select: { id: true } })) {
      throw coded(409, 'RIDER_ACCOUNT', 'Rider accounts are closed through support for now');
    }
    const now = new Date();
    // Unusable on purpose: no one knows the plain text, and the phone is gone.
    const dead = await bcrypt.hash(randomBytes(32).toString('hex'), 4);

    const counts = await this.prisma.$transaction(async (tx) => {
      const mine = () =>
        tx.businessMembership.findMany({
          where: { userId: user.id, status: { in: LIVE_MEMBERSHIP } },
          select: { id: true, businessId: true, role: true, status: true, business: { select: { name: true, status: true } } },
        });
      // Same lock order as every membership change (sorted), so two deletions
      // or a transfer on the same business queue up instead of deadlocking.
      const first = await mine();
      for (const id of [...new Set(first.map((m) => m.businessId))].sort()) await lockBusiness(tx, id);
      const memberships = await mine();

      const blocking = memberships.filter(
        (m) => m.role === BusinessRole.OWNER && m.status === MembershipStatus.ACTIVE && m.business.status !== BusinessStatus.ARCHIVED,
      );
      if (blocking.length) {
        throw coded(
          409,
          'SOLE_OWNER',
          'Transfer ownership or archive these businesses before deleting your account',
          { businesses: blocking.map((m) => ({ id: m.businessId, name: m.business.name, status: m.business.status })) },
        );
      }

      // Only one of two racing deletions gets past this (the row lock queues
      // the other, which then finds it deleted and is refused).
      const claimed = await tx.user.updateMany({ where: { id: user.id, deletedAt: null }, data: { deletedAt: now } });
      if (claimed.count !== 1) throw new UnauthorizedException('Session ended');

      for (const m of memberships) {
        await tx.businessMembership.update({
          where: { id: m.id },
          data: { status: MembershipStatus.REMOVED, removedAt: now, version: { increment: 1 } },
        });
        await audit(tx, { id: user.id, domain: 'business' }, 'membership.removed', { type: 'BusinessMembership', id: m.id }, {
          before: { status: m.status, role: m.role },
          after: { status: MembershipStatus.REMOVED, role: m.role },
          reason: 'Account deleted',
        });
      }

      const claims = await tx.claimRequest.updateMany({
        where: { claimantId: user.id, status: { in: OPEN_CLAIMS } },
        data: { status: ClaimStatus.WITHDRAWN, reason: 'account-deleted', decidedAt: now },
      });
      // Free text a person wrote about themselves goes; the evidence photo is
      // removed by the evidence-retention job once the decision date is set.
      await tx.claimRequest.updateMany({ where: { claimantId: user.id, note: { not: null } }, data: { note: null } });
      const transfers = await tx.ownershipTransfer.updateMany({
        where: { status: { in: OPEN_TRANSFERS }, OR: [{ toUserId: user.id }, { fromUserId: user.id }] },
        data: { status: TransferStatus.CANCELLED, reason: 'account-deleted', version: { increment: 1 } },
      });
      await tx.businessInvite.updateMany({
        where: { createdById: user.id, usedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.placeOwner.deleteMany({ where: { userId: user.id } });

      const sessions = await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'account_deleted' },
      });
      await tx.session.updateMany({ where: { userId: user.id }, data: { userAgent: null } });
      await tx.refreshToken.deleteMany({ where: { session: { userId: user.id } } });

      await tx.user.update({
        where: { id: user.id },
        data: { phone: null, email: null, password: dead, role: UserRole.USER, loyaltyPoints: 0, deletedAt: now },
      });
      await audit(tx, { id: user.id, domain: 'business' }, 'user.deleted', { type: 'User', id: user.id }, {
        before: { role: user.role },
        after: { deletedAt: now.toISOString() },
        reason: 'Deleted by the account holder',
      });
      return {
        membershipsRemoved: memberships.length,
        claimsWithdrawn: claims.count,
        transfersCancelled: transfers.count,
        sessionsRevoked: sessions.count,
      };
    });
    // ADR-062: the account is gone, now its AI conversations. Not awaited and
    // never failing the request: `deleteUserData` retries three times and the
    // daily `ai-user-data-reconcile` job repeats it. Skipped while AI is off.
    if (aiEnabled()) void this.ai.deleteUserData(user.id, auth.sid).catch(() => undefined);
    return { data: { deleted: true, ...counts } };
  }
}
