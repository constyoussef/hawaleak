import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { AuthService } from './auth.service';
import { SessionsService } from './sessions.service';

describe('AuthService.login', () => {
  let service: AuthService;
  const prisma = { user: { findUnique: jest.fn() } };
  const sessions = { start: jest.fn().mockResolvedValue({ accessToken: 'signed-token' }) };

  const userWith = async (role: UserRole) => ({
    id: 'u1',
    email: 'staff@hawaleak.com',
    phone: null,
    password: await bcrypt.hash('correct-password', 4),
    role,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionsService, useValue: sessions },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  it('rejects an unknown email', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.login({ email: 'nobody@x.com', password: 'whatever1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a wrong password', async () => {
    prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
    await expect(
      service.login({ email: 'staff@hawaleak.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessions.start).not.toHaveBeenCalled();
  });

  it.each([UserRole.USER, UserRole.PLACE_OWNER])(
    'forbids non-staff role %s',
    async (role) => {
      prisma.user.findUnique.mockResolvedValue(await userWith(role));
      await expect(
        service.login({ email: 'staff@hawaleak.com', password: 'correct-password' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it.each([UserRole.ADMIN, UserRole.DATA_ENTRY])(
    'signs a token for staff role %s without leaking the hash',
    async (role) => {
      prisma.user.findUnique.mockResolvedValue(await userWith(role));
      const res = await service.login({
        email: 'STAFF@hawaleak.com',
        password: 'correct-password',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'staff@hawaleak.com' },
      });
      expect(sessions.start).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'u1', role, email: 'staff@hawaleak.com' }),
        'staff',
        { refresh: false, audience: 'app' },
      );
      expect(res.data).toEqual({
        accessToken: 'signed-token',
        user: { id: 'u1', email: 'staff@hawaleak.com', phone: null, role },
      });
    },
  );
});
