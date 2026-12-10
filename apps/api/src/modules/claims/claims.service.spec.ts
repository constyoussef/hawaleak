import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma.service';
import { hashClaimCode, normalizeClaimCode } from './claim-code';
import { PERMISSION_KEY } from '../auth/permission.decorator';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';

describe('ClaimsService.issue', () => {
  let service: ClaimsService;
  const prisma = {
    place: { findUnique: jest.fn() },
    claimCode: { updateMany: jest.fn((a) => a), create: jest.fn((a) => a) },
    $transaction: jest.fn().mockResolvedValue([]),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [ClaimsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(ClaimsService);
  });

  it('404s for an unknown place', async () => {
    prisma.place.findUnique.mockResolvedValue(null);
    await expect(service.issue('p1', 'staff1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.claimCode.create).not.toHaveBeenCalled();
  });

  it('stores only the hash, revokes older codes, expires in 30 days', async () => {
    prisma.place.findUnique.mockResolvedValue({ id: 'p1' });
    const res = await service.issue('p1', 'staff1');

    expect(res.data.placeId).toBe('p1');
    expect(res.data.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const plain = normalizeClaimCode(res.data.code)!;

    const revoke = prisma.claimCode.updateMany.mock.calls[0][0];
    expect(revoke.where).toEqual({ placeId: 'p1', usedAt: null, revokedAt: null });
    expect(revoke.data.revokedAt).toBeInstanceOf(Date);

    const created = prisma.claimCode.create.mock.calls[0][0].data;
    expect(created).toMatchObject({ codeHash: hashClaimCode(plain), placeId: 'p1', createdById: 'staff1' });
    expect(JSON.stringify(created)).not.toContain(plain);
    const days = (created.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.99);
    expect(days).toBeLessThanOrEqual(30);
    expect(res.data.expiresAt).toBe(created.expiresAt.toISOString());
  });
});

describe('ClaimsService owners (admin, P1.4: memberships)', () => {
  let service: ClaimsService;
  const prisma = {
    place: { findUnique: jest.fn() },
    businessMembership: { findMany: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    membershipBranch: { deleteMany: jest.fn() },
    auditEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const rows = [
    { userId: 'u1', createdAt: new Date('2026-12-01T10:00:00Z'), user: { phone: '+201012345678' } },
    { userId: 'u2', createdAt: new Date('2026-12-02T10:00:00Z'), user: { phone: '+201112345679' } },
  ];
  const audits = () => prisma.auditEvent.create.mock.calls.map((c) => c[0].data);

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.place.findUnique.mockResolvedValue({ businessId: 'b1' });
    prisma.businessMembership.findMany.mockResolvedValue(rows);
    prisma.businessMembership.updateMany.mockResolvedValue({ count: 1 });
    const moduleRef = await Test.createTestingModule({
      providers: [ClaimsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(ClaimsService);
  });

  it("lists the business's active members oldest first with masked phones only", async () => {
    const res = await service.listOwners('p1');
    expect(prisma.businessMembership.findMany.mock.calls[0][0]).toMatchObject({
      where: { businessId: 'b1', status: 'ACTIVE' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(res).toEqual([
      { userId: 'u1', phoneMasked: '+20 10•••••678', claimedAt: '2026-12-01T10:00:00.000Z' },
      { userId: 'u2', phoneMasked: '+20 11•••••679', claimedAt: '2026-12-02T10:00:00.000Z' },
    ]);
    expect(JSON.stringify(res)).not.toContain('12345678');
  });

  it('lists nobody for a place without a business yet', async () => {
    prisma.place.findUnique.mockResolvedValue({ businessId: null });
    await expect(service.listOwners('p1')).resolves.toEqual([]);
    expect(prisma.businessMembership.findMany).not.toHaveBeenCalled();
  });

  it('404s listing owners of a missing place', async () => {
    prisma.place.findUnique.mockResolvedValue(null);
    await expect(service.listOwners('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes an Admin (status REMOVED, audited as the platform admin) and returns the rest', async () => {
    prisma.businessMembership.findFirst.mockResolvedValueOnce({ id: 'm2', businessId: 'b1', role: 'ADMIN' });
    const res = await service.removeOwner('p1', 'u2', 'admin1');
    expect((prisma.$executeRaw.mock.calls[0][0] as string[]).join('?')).toMatch(/FROM "Business" WHERE id = \? FOR UPDATE/);
    expect(prisma.businessMembership.updateMany).toHaveBeenCalledWith({
      where: { id: 'm2', status: 'ACTIVE' },
      data: expect.objectContaining({ status: 'REMOVED', removedAt: expect.any(Date), version: { increment: 1 } }),
    });
    expect(prisma.businessMembership.update).not.toHaveBeenCalled();
    expect(audits()).toEqual([
      expect.objectContaining({ actorId: 'admin1', actorDomain: 'platform', action: 'membership.removed', entityId: 'm2' }),
    ]);
    expect(res).toHaveLength(2);
  });

  it('removing the Owner promotes the oldest Admin, after the Owner row is removed', async () => {
    prisma.businessMembership.findFirst
      .mockResolvedValueOnce({ id: 'm1', businessId: 'b1', role: 'OWNER' })
      .mockResolvedValueOnce({ id: 'm2' });
    await service.removeOwner('p1', 'u1', 'admin1');
    expect(prisma.businessMembership.findFirst.mock.calls[1][0]).toMatchObject({
      where: { businessId: 'b1', status: 'ACTIVE', role: 'ADMIN' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(prisma.businessMembership.update).toHaveBeenCalledWith({
      where: { id: 'm2' },
      data: { role: 'OWNER', version: { increment: 1 } },
    });
    expect(prisma.businessMembership.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.businessMembership.update.mock.invocationCallOrder[0],
    );
    expect(audits().map((a) => [a.action, a.entityId])).toEqual([
      ['membership.removed', 'm1'],
      ['membership.role_changed', 'm2'],
    ]);
    expect(audits()[1]).toMatchObject({ before: { role: 'ADMIN' }, after: { role: 'OWNER' } });
  });

  it('removing the last member leaves the business without an Owner', async () => {
    prisma.businessMembership.findFirst
      .mockResolvedValueOnce({ id: 'm1', businessId: 'b1', role: 'OWNER' })
      .mockResolvedValueOnce(null);
    prisma.businessMembership.findMany.mockResolvedValue([]);
    await expect(service.removeOwner('p1', 'u1', 'admin1')).resolves.toEqual([]);
    expect(prisma.businessMembership.update).not.toHaveBeenCalled();
  });

  it('404s when the user is not an active member of the place', async () => {
    prisma.businessMembership.findFirst.mockResolvedValue(null);
    await expect(service.removeOwner('p1', 'ux', 'admin1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.businessMembership.updateMany).not.toHaveBeenCalled();
    expect(prisma.businessMembership.findMany).not.toHaveBeenCalled();
  });

  it('both owner endpoints are ADMIN-only', () => {
    for (const handler of [ClaimsController.prototype.owners, ClaimsController.prototype.removeOwner]) {
      expect(Reflect.getMetadata(PERMISSION_KEY, handler)).toBe('owners.manage');
    }
  });
});
