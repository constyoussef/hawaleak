import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { AuthService } from './auth.service';
import { SessionsService } from './sessions.service';
import { MfaService } from './mfa/mfa.service';

describe('AuthService.login', () => {
  let service: AuthService;
  const prisma = { user: { findUnique: jest.fn() } };
  const sessions = { start: jest.fn().mockResolvedValue({ accessToken: 'signed-token' }) };
  const mfa = {
    loginStep: jest.fn().mockResolvedValue(null),
    challenge: jest.fn(async (_id: string, purpose: string) => ({ mfa: purpose, mfaToken: 'challenge', expiresAt: 'soon' })),
    readChallenge: jest.fn().mockResolvedValue('u1'),
    verifyLogin: jest.fn().mockResolvedValue(undefined),
    setup: jest.fn().mockResolvedValue({ secret: 'S', otpauthUri: 'otpauth://x' }),
    enable: jest.fn().mockResolvedValue({ backupCodes: ['a'] }),
  };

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
        { provide: MfaService, useValue: mfa },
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

  describe('two-step sign-in (P1.6)', () => {
    const ADMIN_APP = { refresh: true, audience: 'admin' as const };

    it('answers an admin-app sign-in of an enrolled account with a challenge, not tokens', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
      mfa.loginStep.mockResolvedValueOnce('verify');
      const res = await service.login({ email: 'staff@hawaleak.com', password: 'correct-password' }, ADMIN_APP);
      expect(res.data).toEqual({ mfa: 'verify', mfaToken: 'challenge', expiresAt: 'soon' });
      expect(mfa.challenge).toHaveBeenCalledWith('u1', 'verify');
      expect(sessions.start).not.toHaveBeenCalled();
    });

    it('asks for enrolment when the step says so (required mode)', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
      mfa.loginStep.mockResolvedValueOnce('enroll');
      const res = await service.login({ email: 'staff@hawaleak.com', password: 'correct-password' }, ADMIN_APP);
      expect(res.data).toMatchObject({ mfa: 'enroll' });
    });

    it('checks the password before anything about the second factor', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
      await expect(
        service.login({ email: 'staff@hawaleak.com', password: 'wrong-password' }, ADMIN_APP),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(mfa.loginStep).not.toHaveBeenCalled();
    });

    it('never challenges a mobile-app sign-in: those tokens cannot reach admin-app permissions', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
      const res = await service.login(
        { email: 'staff@hawaleak.com', password: 'correct-password' },
        { refresh: true, audience: 'app' },
      );
      expect(mfa.loginStep).not.toHaveBeenCalled();
      expect(res.data).toHaveProperty('accessToken', 'signed-token');
    });

    it('the code step opens an admin-app session marked as checked, whatever the headers say', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
      const res = await service.loginMfa({ mfaToken: 'challenge', code: '123456' }, { refresh: true, audience: 'app' });
      expect(mfa.readChallenge).toHaveBeenCalledWith('challenge', ['verify', 'enroll']);
      expect(mfa.verifyLogin).toHaveBeenCalledWith('u1', '123456');
      expect(sessions.start).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'u1', role: UserRole.ADMIN }),
        'staff',
        { refresh: true, audience: 'admin' },
        expect.any(Date),
        { mfa: true },
      );
      expect(res.data).toHaveProperty('accessToken', 'signed-token');
    });

    it('opens no session on a wrong code', async () => {
      mfa.verifyLogin.mockRejectedValueOnce(new UnauthorizedException('Invalid code'));
      await expect(service.loginMfa({ mfaToken: 'challenge', code: '000000' }, ADMIN_APP)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(sessions.start).not.toHaveBeenCalled();
    });

    it('refuses the code step for an account that is no longer staff', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.USER));
      await expect(service.loginMfa({ mfaToken: 'challenge', code: '123456' }, ADMIN_APP)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(sessions.start).not.toHaveBeenCalled();
    });

    it('enrolment during sign-in takes only an enroll challenge, and issues no tokens', async () => {
      prisma.user.findUnique.mockResolvedValue(await userWith(UserRole.ADMIN));
      expect(await service.loginMfaSetup({ mfaToken: 'challenge' })).toEqual({
        data: { secret: 'S', otpauthUri: 'otpauth://x' },
      });
      expect(mfa.readChallenge).toHaveBeenLastCalledWith('challenge', ['enroll']);
      expect(await service.loginMfaEnable({ mfaToken: 'challenge', code: '123456' })).toEqual({
        data: { backupCodes: ['a'] },
      });
      expect(mfa.enable).toHaveBeenCalledWith('u1', '123456');
      expect(sessions.start).not.toHaveBeenCalled();
    });
  });
});
