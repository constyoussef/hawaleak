import {
  HttpException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  BusinessRole,
  BusinessStatus,
  ClaimStatus,
  DeliveryActorKind,
  DeliveryOfferStatus,
  DeliveryRequestStatus,
  MembershipStatus,
  RiderStatus,
  TransferStatus,
  IdentityProvider,
  UserRole,
} from '@prisma/client';
import type { AccountDeleted, PasswordChanged } from '@hawaleak/types';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma.service';
import { aiEnabled } from '../ai/ai-enabled.guard';
import { AiGatewayService } from '../ai/ai-gateway.service';
import { audit, lockBusiness } from '../business/memberships';
import { ACTIVE_STATUSES } from '../riders/rider-state-machine';
import type { ChangePasswordDto, DeleteAccountDto } from './dto/account.dto';
import type { JwtPayload } from './jwt-payload';
import { STAFF_ROLES } from './permissions';
import { AppleRevoker } from './oauth/apple-revoker';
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
    @Optional() private readonly apple?: AppleRevoker,
  ) {}
  private readonly log = new Logger(AccountService.name);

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

  private async checkPassword(plain: string, hash: string | null) {
    // A wrong password is 400, never 401: clients read a 401 as "session over".
    // An account with no password (email-code sign-in, ADR-075) can't pass
    // this check; its own change/delete confirmation comes with part A6.
    if (!hash || !(await bcrypt.compare(plain, hash))) throw coded(400, 'INVALID_PASSWORD', 'Password is wrong');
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
   * POST /account/delete and POST /rider/auth/delete: real, immediate, in one
   * transaction (ADR-062, ADR-063).
   * - Refused for staff (403 INTERNAL_ACCOUNT), the Owner of a business that
   *   is not archived (409 SOLE_OWNER), and a rider holding an active delivery
   *   task (409 ACTIVE_DELIVERY). Pending OFFERED offers are declined.
   * - Both `User` and `RiderProfile` stay as tombstones: phone, email, name
   *   and password hash are cleared, so the phone can register again while
   *   records that point at the rows keep working without a person.
   */
  async deleteAccount(auth: JwtPayload, dto: DeleteAccountDto): Promise<{ data: AccountDeleted }> {
    const user = await this.account(auth.sub);
    await this.checkPassword(dto.password, user.password);
    const now = new Date();
    // Read before the transaction removes the sign-in identities (ADR-075).
    const appleTokens = this.apple
      ? (
          await this.prisma.userIdentity.findMany({
            where: { userId: user.id, provider: IdentityProvider.apple, appleTokenSealed: { not: null } },
            select: { appleTokenSealed: true },
          })
        ).flatMap((i) => (i.appleTokenSealed ? [i.appleTokenSealed] : []))
      : [];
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

      const rider = await tx.riderProfile.findUnique({
        where: { userId: user.id },
        select: { id: true, status: true, deletedAt: true },
      });
      const liveRider = rider && !rider.deletedAt && rider.status !== RiderStatus.DELETED ? rider : null;
      if (liveRider) {
        // Lock requests first (sorted), then the rider row (delivery-core lock order).
        const preOffers = await tx.deliveryOffer.findMany({
          where: { riderId: liveRider.id, status: DeliveryOfferStatus.OFFERED },
          select: { id: true, requestId: true },
        });
        for (const reqId of [...new Set(preOffers.map((o) => o.requestId))].sort()) {
          await tx.$executeRaw`SELECT 1 FROM "DeliveryRequest" WHERE id = ${reqId} FOR UPDATE`;
        }
        await tx.$executeRaw`SELECT 1 FROM "RiderProfile" WHERE id = ${liveRider.id} FOR UPDATE`;

        // ADR-063 D1: cannot delete while carrying or assigned to an active run.
        const activeTasks = await tx.deliveryTask.count({
          where: { riderId: liveRider.id, status: { in: ACTIVE_STATUSES } },
        });
        if (activeTasks > 0) {
          throw coded(409, 'ACTIVE_DELIVERY', 'Finish or release your active delivery before deleting your account');
        }
        // ADR-063 D2 (unsettled cash/ledger balance) and D3 (30-day R2 document purge)
        // attach here when Phase 6 ledger and Phase 5 rider documents exist.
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

      let offersDeclined = 0;
      if (liveRider) {
        const openOffers = await tx.deliveryOffer.findMany({
          where: { riderId: liveRider.id, status: DeliveryOfferStatus.OFFERED },
          select: { id: true, requestId: true },
        });
        offersDeclined = openOffers.length;
        if (openOffers.length > 0) {
          await tx.deliveryOffer.updateMany({
            where: { id: { in: openOffers.map((o) => o.id) } },
            data: { status: DeliveryOfferStatus.DECLINED, respondedAt: now },
          });
          for (const reqId of [...new Set(openOffers.map((o) => o.requestId))].sort()) {
            const req = await tx.deliveryRequest.findUnique({
              where: { id: reqId },
              select: { id: true, status: true },
            });
            if (!req) continue;
            const remaining = await tx.deliveryOffer.count({
              where: { requestId: reqId, status: DeliveryOfferStatus.OFFERED },
            });
            const nextStatus =
              req.status === DeliveryRequestStatus.OFFERING && remaining === 0
                ? DeliveryRequestStatus.PENDING
                : req.status;
            if (nextStatus !== req.status) {
              await tx.deliveryRequest.update({
                where: { id: req.id },
                data: { status: nextStatus, version: { increment: 1 } },
              });
            }
            await tx.deliveryRequestEvent.create({
              data: {
                requestId: req.id,
                from: req.status,
                to: nextStatus,
                action: 'delivery_offer.declined',
                actorKind: DeliveryActorKind.RIDER,
                actorId: user.id,
                note: 'account-deleted',
              },
            });
            await audit(tx, { id: user.id, domain: 'rider' }, 'delivery_offer.declined', { type: 'DeliveryRequest', id: req.id }, {
              before: { status: req.status },
              after: { status: nextStatus },
              reason: 'Account deleted',
            });
          }
        }

        await tx.riderProfile.update({
          where: { id: liveRider.id },
          data: {
            status: RiderStatus.DELETED,
            available: false,
            availableChangedAt: now,
            mustChangePassword: false,
            displayName: 'Deleted rider',
            deletedAt: now,
          },
        });
        await audit(tx, { id: user.id, domain: 'rider' }, 'rider.deleted', { type: 'RiderProfile', id: liveRider.id }, {
          before: { status: liveRider.status },
          after: { status: RiderStatus.DELETED, deletedAt: now.toISOString() },
          reason: 'Deleted by the account holder',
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

      // The linked sign-in methods go with the person (and Apple's stored token).
      await tx.userIdentity.deleteMany({ where: { userId: user.id } });

      await tx.user.update({
        where: { id: user.id },
        data: { phone: null, email: null, name: null, password: dead, role: UserRole.USER, loyaltyPoints: 0, deletedAt: now },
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
        offersDeclined,
      };
    });
    // ADR-062: the account is gone, now its AI conversations. Not awaited and
    // never failing the request: `deleteUserData` retries three times and the
    // daily `ai-user-data-reconcile` job repeats it. Skipped while AI is off.
    // Apple (App Store 5.1.1(v)): revoke the sign-in grant. A failure is logged, never blocks.
    for (const sealed of appleTokens) {
      await this.apple!.revoke(sealed).catch((e) => this.log.warn(`Apple revoke failed: ${e instanceof Error ? e.message : e}`));
    }
    if (aiEnabled()) void this.ai.deleteUserData(user.id, auth.sid).catch(() => undefined);
    return { data: { deleted: true, ...counts } };
  }
}
