import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { hashClaimCode } from '../claims/claim-code';
import { AuthService } from './auth.service';

const PHONE = '+201012345678';
const CODE = 'ABCD2345';

describe('AuthService owner flows', () => {
  let service: AuthService;
  let hash: string;
  const tx = {
    user: { create: jest.fn() },
    claimCode: { updateMany: jest.fn() },
    place: { update: jest.fn() },
  };
  const prisma = {
    user: { findUnique: jest.fn() },
    claimCode: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('signed-token') };

  const owner = (over = {}) => ({
    id: 'o1',
    role: UserRole.PLACE_OWNER,
    email: null,
    phone: PHONE,
    password: hash,
    ...over,
  });
  const validCode = (over = {}) => ({
    id: 'c1',
    placeId: 'p1',
    usedAt: null,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 86_400_000),
    ...over,
  });
  const dto = { code: 'abcd-2345', phone: '010 1234 5678', password: 'correct-password' };

  beforeAll(async () => {
    hash = await bcrypt.hash('correct-password', 4);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((fn) => fn(tx));
    tx.claimCode.updateMany.mockResolvedValue({ count: 1 });
    tx.user.create.mockResolvedValue({ id: 'new1', role: UserRole.PLACE_OWNER, email: null, phone: PHONE });
    const moduleRef = await Test.createTestingModule({
      providers: [AuthService, { provide: PrismaService, useValue: prisma }, { provide: JwtService, useValue: jwt }],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  describe('ownerLogin', () => {
    it('gives the same 401 for an unknown phone and a wrong password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const unknown = await service.ownerLogin({ phone: '01012345678', password: 'whatever1' }).catch((e) => e);
      prisma.user.findUnique.mockResolvedValue(owner());
      const wrong = await service.ownerLogin({ phone: '01012345678', password: 'wrong-password' }).catch((e) => e);
      expect(unknown).toBeInstanceOf(UnauthorizedException);
      expect(wrong).toBeInstanceOf(UnauthorizedException);
      expect(unknown.message).toBe(wrong.message);
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('forbids a non-owner account with the right password', async () => {
      prisma.user.findUnique.mockResolvedValue(owner({ role: UserRole.ADMIN }));
      await expect(service.ownerLogin({ phone: '01012345678', password: 'correct-password' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('looks up the normalised phone and signs a phone token', async () => {
      prisma.user.findUnique.mockResolvedValue(owner());
      const res = await service.ownerLogin({ phone: '٠١٠١٢٣٤٥٦٧٨', password: 'correct-password' });
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { phone: PHONE } });
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'o1', role: UserRole.PLACE_OWNER, phone: PHONE });
      expect(res.data.user).toEqual({ id: 'o1', role: UserRole.PLACE_OWNER, email: null, phone: PHONE });
      expect(JSON.stringify(res)).not.toContain(hash);
    });

    it('rejects a malformed phone with 400', async () => {
      await expect(service.ownerLogin({ phone: '123', password: 'x' })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('claim', () => {
    it('creates an owner for a new phone, consuming the code and assigning the place in one transaction', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode());
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await service.claim(dto);

      expect(prisma.claimCode.findUnique).toHaveBeenCalledWith({ where: { codeHash: hashClaimCode(CODE) } });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      const created = tx.user.create.mock.calls[0][0].data;
      expect(created).toMatchObject({ phone: PHONE, role: UserRole.PLACE_OWNER });
      expect(created.password).not.toBe('correct-password');
      expect(await bcrypt.compare('correct-password', created.password)).toBe(true);
      const upd = tx.claimCode.updateMany.mock.calls[0][0];
      expect(upd.where).toMatchObject({ id: 'c1', usedAt: null, revokedAt: null });
      expect(upd.where.expiresAt.gt).toBeInstanceOf(Date);
      expect(upd.data).toMatchObject({ usedById: 'new1' });
      expect(tx.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { ownerId: 'new1' } });
      expect(res.data.accessToken).toBe('signed-token');
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'new1', role: UserRole.PLACE_OWNER, phone: PHONE });
    });

    it('adds the place to an existing owner who proves the password', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode());
      prisma.user.findUnique.mockResolvedValue(owner());
      await service.claim(dto);
      expect(tx.user.create).not.toHaveBeenCalled();
      expect(tx.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { ownerId: 'o1' } });
    });

    it('401s on a wrong password for an existing owner, without burning the code', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode());
      prisma.user.findUnique.mockResolvedValue(owner());
      await expect(service.claim({ ...dto, password: 'wrong-password' })).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([UserRole.ADMIN, UserRole.DATA_ENTRY, UserRole.USER])('401s when the phone belongs to %s', async (role) => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode());
      prisma.user.findUnique.mockResolvedValue(owner({ role }));
      await expect(service.claim(dto)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([
      ['unknown', null],
      ['used', validCode({ usedAt: new Date() })],
      ['revoked', validCode({ revokedAt: new Date() })],
      ['expired', validCode({ expiresAt: new Date(Date.now() - 1000) })],
    ])('gives the same 400 for a %s code', async (_n, row) => {
      prisma.claimCode.findUnique.mockResolvedValue(row);
      await expect(service.claim(dto)).rejects.toThrow(new BadRequestException('Invalid or expired code'));
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('400s when a concurrent claim won the race (updateMany count !== 1)', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode());
      prisma.user.findUnique.mockResolvedValue(null);
      tx.claimCode.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.claim(dto)).rejects.toThrow('Invalid or expired code');
      expect(tx.place.update).not.toHaveBeenCalled();
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('409s, not 500, when the same new phone is registered concurrently (unique index)', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode());
      prisma.user.findUnique.mockResolvedValue(null);
      tx.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' }),
      );
      await expect(service.claim(dto)).rejects.toBeInstanceOf(ConflictException);
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('400s on a malformed code or phone before touching the database', async () => {
      await expect(service.claim({ ...dto, code: 'nope' })).rejects.toThrow('Invalid code');
      await expect(service.claim({ ...dto, phone: '123' })).rejects.toThrow('Invalid phone number');
      expect(prisma.claimCode.findUnique).not.toHaveBeenCalled();
    });
  });
});
