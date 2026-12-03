import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma.service';
import { hashClaimCode, normalizeClaimCode } from './claim-code';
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
