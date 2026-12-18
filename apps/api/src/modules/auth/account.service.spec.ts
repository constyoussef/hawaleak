import { UnauthorizedException } from '@nestjs/common';
import { THROTTLER_LIMIT, THROTTLER_TTL } from '@nestjs/throttler/dist/throttler.constants';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { LOGIN_LIMIT } from './auth.controller';
import { ChangePasswordDto, DeleteAccountDto } from './dto/account.dto';

const PASSWORD = 'correct-password';

describe('AccountService', () => {
  let hash: string;
  const tx = {
    user: { update: jest.fn(), updateMany: jest.fn() },
    businessMembership: { findMany: jest.fn(), update: jest.fn() },
    riderProfile: { findUnique: jest.fn(), update: jest.fn() },
    deliveryOffer: { findMany: jest.fn(), updateMany: jest.fn(), count: jest.fn() },
    deliveryTask: { count: jest.fn() },
    deliveryRequest: { findUnique: jest.fn(), update: jest.fn() },
    deliveryRequestEvent: { create: jest.fn() },
    claimRequest: { updateMany: jest.fn() },
    ownershipTransfer: { updateMany: jest.fn() },
    businessInvite: { updateMany: jest.fn() },
    placeOwner: { deleteMany: jest.fn() },
    userIdentity: { deleteMany: jest.fn() },
    session: { updateMany: jest.fn() },
    refreshToken: { deleteMany: jest.fn() },
    auditEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
  };
  const prisma = {
    user: { findUnique: jest.fn() },
    userIdentity: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const sessions = { revokeOthers: jest.fn(), revokeAll: jest.fn() };
  const ai = { deleteUserData: jest.fn() };
  let service: AccountService;

  const account = (over = {}) => ({ id: 'u1', role: UserRole.PLACE_OWNER, password: hash, deletedAt: null, ...over });
  const auth = { sub: 'u1', role: UserRole.PLACE_OWNER, sid: 's1' };
  const membership = (over = {}) => ({
    id: 'm1',
    businessId: 'b1',
    role: 'ADMIN',
    status: 'ACTIVE',
    business: { name: 'Shop', status: 'ACTIVE' },
    ...over,
  });
  const auditActions = () => tx.auditEvent.create.mock.calls.map((c) => c[0].data.action);

  beforeAll(async () => {
    hash = await bcrypt.hash(PASSWORD, 4);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AccountService(prisma as never, sessions as never, ai as never);
    prisma.user.findUnique.mockResolvedValue(account());
    ai.deleteUserData.mockResolvedValue(true);
    prisma.$transaction.mockImplementation((fn) => fn(tx));
    tx.user.updateMany.mockResolvedValue({ count: 1 });
    tx.businessMembership.findMany.mockResolvedValue([]);
    tx.riderProfile.findUnique.mockResolvedValue(null);
    tx.deliveryOffer.findMany.mockResolvedValue([]);
    tx.deliveryOffer.count.mockResolvedValue(0);
    tx.deliveryTask.count.mockResolvedValue(0);
    tx.claimRequest.updateMany.mockResolvedValue({ count: 0 });
    tx.ownershipTransfer.updateMany.mockResolvedValue({ count: 0 });
    tx.session.updateMany.mockResolvedValue({ count: 2 });
    sessions.revokeOthers.mockResolvedValue(3);
    sessions.revokeAll.mockResolvedValue(4);
  });

  describe('changePassword', () => {
    const dto = { currentPassword: PASSWORD, newPassword: 'brand-new-password' };

    it('stores a new hash, audits it and revokes every other session but keeps this one', async () => {
      const res = await service.changePassword(auth, dto);
      expect(res).toEqual({ data: { sessionsRevoked: 3 } });
      const saved = tx.user.update.mock.calls[0][0].data.password as string;
      expect(await bcrypt.compare('brand-new-password', saved)).toBe(true);
      expect(auditActions()).toEqual(['user.password_changed']);
      expect(JSON.stringify(tx.auditEvent.create.mock.calls)).not.toContain('brand-new-password');
      expect(sessions.revokeOthers).toHaveBeenCalledWith('u1', 's1', 'password_changed');
      expect(sessions.revokeAll).not.toHaveBeenCalled();
    });

    it('a token without a session id ends every session', async () => {
      await service.changePassword({ sub: 'u1', role: UserRole.PLACE_OWNER }, dto);
      expect(sessions.revokeAll).toHaveBeenCalledWith('u1', 'password_changed');
    });

    it('a wrong current password is 400 INVALID_PASSWORD (never 401) and changes nothing', async () => {
      await expect(service.changePassword(auth, { ...dto, currentPassword: 'nope-nope' })).rejects.toMatchObject({
        status: 400,
        response: { code: 'INVALID_PASSWORD' },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(sessions.revokeOthers).not.toHaveBeenCalled();
    });

    it('the same password again is 400 PASSWORD_UNCHANGED', async () => {
      await expect(service.changePassword(auth, { currentPassword: PASSWORD, newPassword: PASSWORD })).rejects.toMatchObject({
        status: 400,
        response: { code: 'PASSWORD_UNCHANGED' },
      });
    });

    it('refuses staff with 403 INTERNAL_ACCOUNT', async () => {
      prisma.user.findUnique.mockResolvedValue(account({ role: UserRole.ADMIN }));
      await expect(service.changePassword(auth, dto)).rejects.toMatchObject({ status: 403, response: { code: 'INTERNAL_ACCOUNT' } });
    });

    it('refuses a deleted or missing account with 401', async () => {
      prisma.user.findUnique.mockResolvedValue(account({ deletedAt: new Date() }));
      await expect(service.changePassword(auth, dto)).rejects.toBeInstanceOf(UnauthorizedException);
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.changePassword(auth, dto)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('deleteAccount', () => {
    const dto = { password: PASSWORD, confirm: true as const };

    it('anonymises the row: no phone, no email, an unusable password, deletedAt set', async () => {
      await service.deleteAccount(auth, dto);
      const data = tx.user.update.mock.calls[0][0].data;
      expect(data).toMatchObject({ phone: null, email: null, role: UserRole.USER, loyaltyPoints: 0 });
      expect(data.deletedAt).toBeInstanceOf(Date);
      expect(await bcrypt.compare(PASSWORD, data.password)).toBe(false);
      expect(tx.user.update.mock.calls[0][0].where).toEqual({ id: 'u1' });
      expect(auditActions()).toEqual(['user.deleted']);
    });

    it('removes the linked sign-in identities and the name', async () => {
      await service.deleteAccount(auth, dto);
      expect(tx.userIdentity.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
      expect(tx.user.update.mock.calls[0][0].data).toMatchObject({ name: null });
    });

    describe('Apple revocation (ADR-075)', () => {
      const apple = { revoke: jest.fn() };
      beforeEach(() => {
        apple.revoke.mockReset().mockResolvedValue(true);
        prisma.userIdentity.findMany.mockResolvedValue([{ appleTokenSealed: 'sealed-1' }]);
        service = new AccountService(prisma as never, sessions as never, ai as never, apple as never);
      });

      it('revokes the stored Apple token after the account is deleted', async () => {
        const res = await service.deleteAccount(auth, dto);
        expect(res.data.deleted).toBe(true);
        expect(apple.revoke).toHaveBeenCalledWith('sealed-1');
        // read before the identities were removed
        expect(prisma.userIdentity.findMany.mock.invocationCallOrder[0]).toBeLessThan(tx.userIdentity.deleteMany.mock.invocationCallOrder[0]);
        expect(apple.revoke.mock.invocationCallOrder[0]).toBeGreaterThan(tx.userIdentity.deleteMany.mock.invocationCallOrder[0]);
      });

      it('a failing (or throwing) revoke never blocks the deletion', async () => {
        apple.revoke.mockResolvedValueOnce(false);
        expect((await service.deleteAccount(auth, dto)).data.deleted).toBe(true);
        apple.revoke.mockRejectedValueOnce(new Error('apple down'));
        expect((await service.deleteAccount(auth, dto)).data.deleted).toBe(true);
      });

      it('does nothing for an account without an Apple token', async () => {
        prisma.userIdentity.findMany.mockResolvedValue([]);
        await service.deleteAccount(auth, dto);
        expect(apple.revoke).not.toHaveBeenCalled();
      });

      it('does not revoke when the deletion itself is refused', async () => {
        tx.businessMembership.findMany.mockResolvedValue([membership({ role: 'OWNER' })]);
        await expect(service.deleteAccount(auth, dto)).rejects.toMatchObject({ status: 409 });
        expect(apple.revoke).not.toHaveBeenCalled();
      });
    });

    it('revokes every session, wipes device info and deletes refresh tokens', async () => {
      const res = await service.deleteAccount(auth, dto);
      expect(tx.session.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', revokedAt: null },
        data: expect.objectContaining({ revokeReason: 'account_deleted' }),
      });
      expect(tx.session.updateMany).toHaveBeenCalledWith({ where: { userId: 'u1' }, data: { userAgent: null } });
      expect(tx.refreshToken.deleteMany).toHaveBeenCalled();
      expect(res.data).toMatchObject({ deleted: true, sessionsRevoked: 2 });
    });

    it('removes memberships (ACTIVE, SUSPENDED, INVITED), including an Owner of an archived business, and audits each', async () => {
      tx.businessMembership.findMany.mockResolvedValue([
        membership({ id: 'm1' }),
        membership({ id: 'm2', businessId: 'b2', status: 'SUSPENDED', role: 'STAFF' }),
        membership({ id: 'm3', businessId: 'b3', role: 'OWNER', business: { name: 'Old', status: 'ARCHIVED' } }),
      ]);
      const res = await service.deleteAccount(auth, dto);
      expect(tx.businessMembership.update.mock.calls.map((c) => c[0].where.id)).toEqual(['m1', 'm2', 'm3']);
      for (const c of tx.businessMembership.update.mock.calls) expect(c[0].data.status).toBe('REMOVED');
      expect(auditActions().filter((a) => a === 'membership.removed')).toHaveLength(3);
      expect(res.data.membershipsRemoved).toBe(3);
      // Each business is locked once, in sorted order.
      expect(tx.$executeRaw).toHaveBeenCalledTimes(3);
    });

    describe('AI data (ADR-062)', () => {
      const saved = process.env.AI;
      afterEach(() => {
        if (saved === undefined) delete process.env.AI;
        else process.env.AI = saved;
      });

      it('deletes the AI data after the commit when AI is on, with the revoked session id', async () => {
        process.env.AI = 'on';
        await service.deleteAccount(auth, dto);
        expect(ai.deleteUserData).toHaveBeenCalledWith('u1', 's1');
        expect(prisma.$transaction.mock.invocationCallOrder[0]).toBeLessThan(ai.deleteUserData.mock.invocationCallOrder[0]);
      });

      it('does not call the AI service while AI is off', async () => {
        delete process.env.AI;
        await service.deleteAccount(auth, dto);
        expect(ai.deleteUserData).not.toHaveBeenCalled();
      });

      it('still deletes the account when the AI call rejects, and does not wait for it', async () => {
        process.env.AI = 'on';
        ai.deleteUserData.mockReturnValue(new Promise(() => undefined)); // never settles
        await expect(service.deleteAccount(auth, dto)).resolves.toMatchObject({ data: { deleted: true } });
        ai.deleteUserData.mockRejectedValue(new Error('down'));
        await expect(service.deleteAccount(auth, dto)).resolves.toMatchObject({ data: { deleted: true } });
      });

      it('does not call the AI service when the deletion is refused (SOLE_OWNER)', async () => {
        process.env.AI = 'on';
        tx.businessMembership.findMany.mockResolvedValue([membership({ role: 'OWNER' })]);
        await service.deleteAccount(auth, dto).catch(() => undefined);
        expect(ai.deleteUserData).not.toHaveBeenCalled();
      });
    });

    it('blocks the Owner of a business that is not archived with 409 SOLE_OWNER and changes nothing', async () => {
      tx.businessMembership.findMany.mockResolvedValue([
        membership({ id: 'm1', role: 'OWNER', business: { name: 'My shop', status: 'ACTIVE' } }),
        membership({ id: 'm2', businessId: 'b2', role: 'OWNER', business: { name: 'Draft', status: 'DRAFT' } }),
      ]);
      const err = await service.deleteAccount(auth, dto).catch((e) => e);
      expect(err.status).toBe(409);
      expect(err.response).toMatchObject({
        code: 'SOLE_OWNER',
        businesses: [
          { id: 'b1', name: 'My shop', status: 'ACTIVE' },
          { id: 'b2', name: 'Draft', status: 'DRAFT' },
        ],
      });
      expect(tx.user.update).not.toHaveBeenCalled();
      expect(tx.businessMembership.update).not.toHaveBeenCalled();
      expect(tx.session.updateMany).not.toHaveBeenCalled();
    });

    it('a wrong password is 400 INVALID_PASSWORD and does not even open the transaction', async () => {
      await expect(service.deleteAccount(auth, { ...dto, password: 'nope-nope' })).rejects.toMatchObject({
        status: 400,
        response: { code: 'INVALID_PASSWORD' },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('does not reveal which businesses block to someone with the wrong password', async () => {
      tx.businessMembership.findMany.mockResolvedValue([membership({ role: 'OWNER' })]);
      const err = await service.deleteAccount(auth, { ...dto, password: 'nope-nope' }).catch((e) => e);
      expect(err.response.businesses).toBeUndefined();
    });

    it.each([UserRole.ADMIN, UserRole.DATA_ENTRY])('refuses a %s account with 403 INTERNAL_ACCOUNT', async (role) => {
      prisma.user.findUnique.mockResolvedValue(account({ role }));
      await expect(service.deleteAccount(auth, dto)).rejects.toMatchObject({ status: 403, response: { code: 'INTERNAL_ACCOUNT' } });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('blocks a rider with an active delivery (409 ACTIVE_DELIVERY, D1) and changes nothing', async () => {
      tx.riderProfile.findUnique.mockResolvedValue({ id: 'r1', status: 'ACTIVE', deletedAt: null });
      tx.deliveryTask.count.mockResolvedValue(1);
      await expect(service.deleteAccount(auth, dto)).rejects.toMatchObject({
        status: 409,
        response: { code: 'ACTIVE_DELIVERY' },
      });
      expect(tx.user.updateMany).not.toHaveBeenCalled();
      expect(tx.riderProfile.update).not.toHaveBeenCalled();
      expect(tx.session.updateMany).not.toHaveBeenCalled();
    });

    it.each(['ACTIVE', 'SUSPENDED', 'PENDING'] as const)(
      'tombstones a %s rider (D5), declines open offers and returns offersDeclined',
      async (riderStatus) => {
        tx.riderProfile.findUnique.mockResolvedValue({ id: 'r1', status: riderStatus, deletedAt: null });
        tx.deliveryOffer.findMany.mockResolvedValue([
          { id: 'o1', requestId: 'req-b' },
          { id: 'o2', requestId: 'req-a' },
        ]);
        tx.deliveryRequest.findUnique
          .mockResolvedValueOnce({ id: 'req-a', status: 'OFFERING' })
          .mockResolvedValueOnce({ id: 'req-b', status: 'OFFERING' });
        tx.deliveryOffer.count
          .mockResolvedValueOnce(0) // req-a has no more offers -> moves back to PENDING
          .mockResolvedValueOnce(1); // req-b still has another offer -> stays OFFERING

        const res = await service.deleteAccount(auth, dto);

        expect(res.data).toMatchObject({ deleted: true, offersDeclined: 2 });
        expect(tx.deliveryOffer.updateMany).toHaveBeenCalledWith({
          where: { id: { in: ['o1', 'o2'] } },
          data: { status: 'DECLINED', respondedAt: expect.any(Date) },
        });
        expect(tx.deliveryRequest.update).toHaveBeenCalledTimes(1);
        expect(tx.deliveryRequest.update).toHaveBeenCalledWith({
          where: { id: 'req-a' },
          data: { status: 'PENDING', version: { increment: 1 } },
        });
        expect(tx.deliveryRequestEvent.create).toHaveBeenCalledTimes(2);
        expect(tx.riderProfile.update).toHaveBeenCalledWith({
          where: { id: 'r1' },
          data: expect.objectContaining({
            status: 'DELETED',
            available: false,
            mustChangePassword: false,
            displayName: 'Deleted rider',
            deletedAt: expect.any(Date),
          }),
        });
        expect(auditActions()).toEqual(
          expect.arrayContaining(['delivery_offer.declined', 'rider.deleted', 'user.deleted']),
        );
      },
    );

    it('checks both sole-owner and active-delivery blocks for dual-role accounts (D4)', async () => {
      tx.businessMembership.findMany.mockResolvedValue([
        membership({ id: 'm1', role: 'OWNER', business: { name: 'My shop', status: 'ACTIVE' } }),
      ]);
      tx.riderProfile.findUnique.mockResolvedValue({ id: 'r1', status: 'ACTIVE', deletedAt: null });
      await expect(service.deleteAccount(auth, dto)).rejects.toMatchObject({
        status: 409,
        response: { code: 'SOLE_OWNER' },
      });
      expect(tx.riderProfile.update).not.toHaveBeenCalled();

      // When business is archived and rider has no active task, both User and RiderProfile tombstone together.
      tx.businessMembership.findMany.mockResolvedValue([
        membership({ id: 'm1', role: 'OWNER', business: { name: 'Old', status: 'ARCHIVED' } }),
      ]);
      const res = await service.deleteAccount(auth, dto);
      expect(res.data).toMatchObject({ deleted: true, membershipsRemoved: 1, offersDeclined: 0 });
      expect(tx.riderProfile.update).toHaveBeenCalledTimes(1);
      expect(tx.user.update).toHaveBeenCalledTimes(1);
    });

    it('withdraws open claims, clears claim notes, cancels open transfers, revokes open invites, drops legacy ownerships', async () => {
      tx.claimRequest.updateMany.mockResolvedValueOnce({ count: 2 }).mockResolvedValueOnce({ count: 5 });
      tx.ownershipTransfer.updateMany.mockResolvedValue({ count: 1 });
      const res = await service.deleteAccount(auth, dto);
      expect(tx.claimRequest.updateMany.mock.calls[0][0]).toMatchObject({
        where: { claimantId: 'u1', status: { in: ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'] } },
        data: { status: 'WITHDRAWN' },
      });
      expect(tx.claimRequest.updateMany.mock.calls[1][0]).toMatchObject({ data: { note: null } });
      expect(tx.ownershipTransfer.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'CANCELLED' });
      expect(tx.businessInvite.updateMany.mock.calls[0][0].where).toMatchObject({ createdById: 'u1', usedAt: null, revokedAt: null });
      expect(tx.placeOwner.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
      expect(res.data).toMatchObject({ claimsWithdrawn: 2, transfersCancelled: 1 });
    });

    it('never puts the phone or the password in the audit log', async () => {
      await service.deleteAccount(auth, dto);
      const logged = JSON.stringify(tx.auditEvent.create.mock.calls);
      expect(logged).not.toContain(PASSWORD);
      expect(logged).not.toMatch(/phone|password/i);
    });

    it('the second of two racing deletions is refused with 401 and changes nothing', async () => {
      tx.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.deleteAccount(auth, dto)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(tx.user.update).not.toHaveBeenCalled();
      expect(tx.session.updateMany).not.toHaveBeenCalled();
    });

    it('refuses an already deleted account with 401', async () => {
      prisma.user.findUnique.mockResolvedValue(account({ deletedAt: new Date() }));
      await expect(service.deleteAccount(auth, dto)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});

describe('account routes', () => {
  const limit = (handler: object) => ({
    limit: Reflect.getMetadata(`${THROTTLER_LIMIT}default`, handler),
    ttl: Reflect.getMetadata(`${THROTTLER_TTL}default`, handler),
  });

  it.each(['changePassword', 'deleteAccount'] as const)('%s is throttled exactly like login', (name) => {
    expect(limit(AccountController.prototype[name])).toEqual({ limit: LOGIN_LIMIT.default.limit, ttl: LOGIN_LIMIT.default.ttl });
  });
});

describe('account DTOs', () => {
  const errors = (cls: new () => object, body: object) => validate(plainToInstance(cls, body)).then((e) => e.map((x) => x.property));

  it('the new password follows the sign-up policy (8 to 72 characters)', async () => {
    expect(await errors(ChangePasswordDto, { currentPassword: 'x', newPassword: 'short' })).toEqual(['newPassword']);
    expect(await errors(ChangePasswordDto, { currentPassword: 'x', newPassword: 'a'.repeat(73) })).toEqual(['newPassword']);
    expect(await errors(ChangePasswordDto, { currentPassword: 'x', newPassword: 'long-enough' })).toEqual([]);
  });

  it('deletion needs an explicit confirm: true', async () => {
    expect(await errors(DeleteAccountDto, { password: 'x' })).toContain('confirm');
    expect(await errors(DeleteAccountDto, { password: 'x', confirm: false })).toContain('confirm');
    expect(await errors(DeleteAccountDto, { password: 'x', confirm: 'true' })).toContain('confirm');
    expect(await errors(DeleteAccountDto, { password: 'x', confirm: true })).toEqual([]);
  });
});
