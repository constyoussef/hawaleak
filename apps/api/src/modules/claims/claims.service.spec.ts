import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma.service';
import { hashClaimCode, normalizeClaimCode } from './claim-code';
import { ROLES_KEY } from '../auth/roles.decorator';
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

describe('ClaimsService owners (admin)', () => {
  let service: ClaimsService;
  const prisma = {
    place: { findUnique: jest.fn() },
    placeOwner: { findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const rows = [
    { userId: 'u1', createdAt: new Date('2026-12-01T10:00:00Z'), user: { phone: '+201012345678' } },
    { userId: 'u2', createdAt: new Date('2026-12-02T10:00:00Z'), user: { phone: '+201112345679' } },
  ];

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.placeOwner.findMany.mockResolvedValue(rows);
    const moduleRef = await Test.createTestingModule({
      providers: [ClaimsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(ClaimsService);
  });

  it('lists owners oldest first with masked phones only', async () => {
    prisma.place.findUnique.mockResolvedValue({ id: 'p1' });
    const res = await service.listOwners('p1');
    expect(prisma.placeOwner.findMany.mock.calls[0][0]).toMatchObject({
      where: { placeId: 'p1' },
      orderBy: { createdAt: 'asc' },
    });
    expect(res).toEqual([
      { userId: 'u1', phoneMasked: '+20 10•••••678', claimedAt: '2026-12-01T10:00:00.000Z' },
      { userId: 'u2', phoneMasked: '+20 11•••••679', claimedAt: '2026-12-02T10:00:00.000Z' },
    ]);
    expect(JSON.stringify(res)).not.toContain('12345678');
  });

  it('404s listing owners of a missing place', async () => {
    prisma.place.findUnique.mockResolvedValue(null);
    await expect(service.listOwners('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes an owner and returns the remaining list', async () => {
    prisma.placeOwner.deleteMany.mockResolvedValue({ count: 1 });
    const res = await service.removeOwner('p1', 'u1');
    expect(prisma.placeOwner.deleteMany).toHaveBeenCalledWith({ where: { placeId: 'p1', userId: 'u1' } });
    expect(res).toHaveLength(2);
  });

  it('404s when the user is not an owner of the place', async () => {
    prisma.placeOwner.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.removeOwner('p1', 'ux')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.placeOwner.findMany).not.toHaveBeenCalled();
  });

  it('both owner endpoints are ADMIN-only', () => {
    for (const handler of [ClaimsController.prototype.owners, ClaimsController.prototype.removeOwner]) {
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['ADMIN']);
    }
  });
});
