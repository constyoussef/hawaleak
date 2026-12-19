import { UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { durationMs, hashToken, kindAllows, REUSE_GRACE_MS, SessionsService } from './sessions.service';

const NOW = new Date('2026-12-10T12:00:00Z');
const owner = { id: 'o1', role: UserRole.PLACE_OWNER, email: null, phone: '+201012345678' };
const staff = { id: 's1', role: UserRole.ADMIN, email: 'staff@hawaleak.com', phone: null };

function setup(env: Record<string, string> = {}) {
  const prisma = {
    session: {
      create: jest.fn().mockResolvedValue({ id: 'sess1' }),
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    pushToken: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    riderProfile: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
    refreshToken: {
      create: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const jwt = {
    signAsync: jest.fn(async (_p: unknown, o: { expiresIn: string; audience: string }) => `jwt:${o.expiresIn}:${o.audience}`),
  };
  const config = { get: jest.fn((k: string, d?: string) => env[k] ?? d) };
  const service = new SessionsService(prisma as never, jwt as never, config as never);
  return { prisma, jwt, service };
}

describe('SessionsService.start', () => {
  it('gives old clients one long token, still tied to a revocable session', async () => {
    const { prisma, jwt, service } = setup();
    const res = await service.start(owner, 'owner', { refresh: false, audience: 'app', userAgent: 'okhttp' }, NOW);
    expect(prisma.session.create).toHaveBeenCalledWith({
      data: { userId: 'o1', audience: 'app', kind: 'owner', userAgent: 'okhttp', mfaAt: null },
      select: { id: true },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: 'o1', role: UserRole.PLACE_OWNER, phone: '+201012345678', sid: 'sess1' },
      { expiresIn: '7d', audience: 'app' },
    );
    expect(res).toEqual({ accessToken: 'jwt:7d:app' });
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('gives refresh clients a 15-minute token and a refresh token stored only as a hash', async () => {
    const { prisma, jwt, service } = setup();
    const res = await service.start(staff, 'staff', { refresh: true, audience: 'admin' }, NOW);
    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: 's1', role: UserRole.ADMIN, email: 'staff@hawaleak.com', sid: 'sess1' },
      { expiresIn: '15m', audience: 'admin' },
    );
    expect(res.accessToken).toBe('jwt:15m:admin');
    expect(res.accessTokenExpiresAt).toBe('2026-12-10T12:15:00.000Z');
    expect(res.refreshToken).toMatch(/^[\w-]{43}$/);
    const stored = prisma.refreshToken.create.mock.calls[0][0].data;
    expect(stored.tokenHash).toBe(hashToken(res.refreshToken!));
    expect(stored.tokenHash).not.toContain(res.refreshToken);
    expect(stored.expiresAt).toEqual(new Date(NOW.getTime() + 30 * 86_400_000));
  });

  it('marks a session that passed the second factor, and its tokens say so (amr)', async () => {
    const { prisma, jwt, service } = setup();
    await service.start(staff, 'staff', { refresh: true, audience: 'admin' }, NOW, { mfa: true });
    expect(prisma.session.create.mock.calls[0][0].data.mfaAt).toEqual(NOW);
    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: 's1', role: UserRole.ADMIN, email: 'staff@hawaleak.com', sid: 'sess1', amr: ['pwd', 'otp'] },
      { expiresIn: '15m', audience: 'admin' },
    );
  });

  it('records the business audience on the session and in the token', async () => {
    const { prisma, service } = setup();
    const res = await service.start(owner, 'owner', { refresh: true, audience: 'business' }, NOW);
    expect(prisma.session.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ audience: 'business', kind: 'owner' }) }),
    );
    expect(res).toMatchObject({ accessToken: 'jwt:15m:business' });
  });

  it('falls back to long tokens for everyone when REFRESH_TOKENS=off', async () => {
    const { service } = setup({ REFRESH_TOKENS: 'off' });
    const res = await service.start(owner, 'owner', { refresh: true, audience: 'app' }, NOW);
    expect(res).toEqual({ accessToken: 'jwt:7d:app' });
  });
});

describe('SessionsService.refresh', () => {
  const row = (over: Record<string, unknown> = {}, session: Record<string, unknown> = {}) => ({
    id: 'rt1',
    expiresAt: new Date(NOW.getTime() + 86_400_000),
    usedAt: null,
    ...over,
    session: { id: 'sess1', revokedAt: null, kind: 'owner', audience: 'app', user: owner, ...session },
  });

  it('rotates: spends the old token and returns a new pair in the same session', async () => {
    const { prisma, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(row());
    const res = await service.refresh('old-token-value-xxxxxxxx', NOW);
    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashToken('old-token-value-xxxxxxxx') } }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({ where: { id: 'rt1', usedAt: null }, data: { usedAt: NOW } });
    expect(res.accessToken).toBe('jwt:15m:app');
    expect(res.refreshToken).toBeDefined();
    expect(res.user).toBe(owner);
    expect(prisma.session.updateMany).not.toHaveBeenCalled();
  });

  it('keeps the business audience across refresh', async () => {
    const { prisma, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(row({}, { audience: 'business' }));
    const res = await service.refresh('old-token-value-xxxxxxxx', NOW);
    expect(res.accessToken).toBe('jwt:15m:business');
  });

  it('keeps the delivery audience across refresh of a rider session, while the rider is ACTIVE', async () => {
    const { prisma, service } = setup();
    const rider = { ...owner, id: 'r1', role: UserRole.USER };
    prisma.refreshToken.findUnique.mockResolvedValue(
      row({}, { kind: 'rider', audience: 'delivery', userId: 'r1', user: rider }),
    );
    const res = await service.refresh('old-token-value-xxxxxxxx', NOW);
    expect(res.accessToken).toBe('jwt:15m:delivery');
    expect(prisma.riderProfile.findUnique).toHaveBeenCalledWith({ where: { userId: 'r1' }, select: { status: true } });
  });

  it.each(['SUSPENDED', 'PENDING', undefined])('refuses to refresh a rider session once the rider is %p', async (status) => {
    const { prisma, service } = setup();
    prisma.riderProfile.findUnique.mockResolvedValue(status ? { status } : null);
    prisma.refreshToken.findUnique.mockResolvedValue(
      row({}, { kind: 'rider', audience: 'delivery', userId: 'r1', user: { ...owner, role: UserRole.USER } }),
    );
    await expect(service.refresh('old-token-value-xxxxxxxx', NOW)).rejects.toThrow(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { revokedAt: NOW, revokeReason: 'rider_inactive' } }),
    );
  });

  it('keeps amr across refresh for a session that passed the second factor', async () => {
    const { prisma, jwt, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(
      row({}, { kind: 'staff', audience: 'admin', user: staff, mfaAt: new Date(NOW.getTime() - 60_000) }),
    );
    await service.refresh('old-token-value-xxxxxxxx', NOW);
    expect(jwt.signAsync.mock.calls[0][0]).toMatchObject({ sid: 'sess1', amr: ['pwd', 'otp'] });
  });

  it('gives no amr on refresh of a password-only session', async () => {
    const { prisma, jwt, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(row({}, { kind: 'staff', audience: 'admin', user: staff, mfaAt: null }));
    await service.refresh('old-token-value-xxxxxxxx', NOW);
    expect(jwt.signAsync.mock.calls[0][0]).not.toHaveProperty('amr');
  });

  it.each([
    ['unknown', null],
    ['expired', row({ expiresAt: new Date(NOW.getTime() - 1) })],
    ['from a revoked session', row({}, { revokedAt: new Date(NOW.getTime() - 1) })],
  ])('rejects a token that is %s', async (_label, found) => {
    const { prisma, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(found);
    await expect(service.refresh('t'.repeat(30), NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('revokes the whole session when a spent token comes back after the grace period', async () => {
    const { prisma, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(row({ usedAt: new Date(NOW.getTime() - REUSE_GRACE_MS - 1) }));
    await expect(service.refresh('t'.repeat(30), NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { id: 'sess1', revokedAt: null },
      data: { revokedAt: NOW, revokeReason: 'refresh_reuse' },
    });
  });

  it('treats a spent token within the grace period as a client race, not theft', async () => {
    const { prisma, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(row({ usedAt: new Date(NOW.getTime() - 2_000) }));
    const res = await service.refresh('t'.repeat(30), NOW);
    expect(res.refreshToken).toBeDefined();
    expect(prisma.session.updateMany).not.toHaveBeenCalled();
  });

  it('ends the session when the account no longer has the role it signed in with', async () => {
    const { prisma, service } = setup();
    prisma.refreshToken.findUnique.mockResolvedValue(row({}, { kind: 'staff', user: { ...staff, role: UserRole.USER } }));
    await expect(service.refresh('t'.repeat(30), NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { revokedAt: NOW, revokeReason: 'role_changed' } }),
    );
  });

  it('refuses everything when refresh tokens are switched off', async () => {
    const { prisma, service } = setup({ REFRESH_TOKENS: 'off' });
    await expect(service.refresh('t'.repeat(30), NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.refreshToken.findUnique).not.toHaveBeenCalled();
  });
});

describe('SessionsService.check', () => {
  const session = (over: Record<string, unknown> = {}) => ({
    revokedAt: null,
    kind: 'staff',
    lastUsedAt: new Date(NOW.getTime() - 5_000),
    user: { role: UserRole.ADMIN },
    ...over,
  });

  it('returns the current role of an open session without touching it every call', async () => {
    const { prisma, service } = setup();
    prisma.session.findUnique.mockResolvedValue(session());
    await expect(service.check('sess1', NOW)).resolves.toEqual({ role: UserRole.ADMIN });
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  it('updates lastUsedAt at most once a minute', async () => {
    const { prisma, service } = setup();
    prisma.session.findUnique.mockResolvedValue(session({ lastUsedAt: new Date(NOW.getTime() - 61_000) }));
    await service.check('sess1', NOW);
    expect(prisma.session.update).toHaveBeenCalledWith({ where: { id: 'sess1' }, data: { lastUsedAt: NOW } });
  });

  it.each([
    ['missing', null],
    ['revoked', session({ revokedAt: NOW })],
    ['a staff session of a demoted account', session({ user: { role: UserRole.USER } })],
    ['an owner session of a staff account', session({ kind: 'owner', user: { role: UserRole.DATA_ENTRY } })],
  ])('refuses a session that is %s', async (_label, found) => {
    const { prisma, service } = setup();
    prisma.session.findUnique.mockResolvedValue(found);
    await expect(service.check('sess1', NOW)).resolves.toBeNull();
  });
});

describe('SessionsService.revokeAll', () => {
  it('revokes every open session of the user', async () => {
    const { prisma, service } = setup();
    prisma.session.updateMany.mockResolvedValue({ count: 3 });
    await expect(service.revokeAll('o1', 'logout_all', NOW)).resolves.toBe(3);
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 'o1', revokedAt: null },
      data: { revokedAt: NOW, revokeReason: 'logout_all' },
    });
  });

  it('removes every push token of the user (sign out everywhere, suspension)', async () => {
    const { prisma, service } = setup();
    await service.revokeAll('o1', 'logout_all', NOW);
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'o1' } });
  });
});

describe('SessionsService.revoke and push tokens', () => {
  it('logout removes the push tokens its session registered, and only those', async () => {
    const { prisma, service } = setup();
    await service.revoke('sess1', 'logout', NOW);
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({ where: { sessionId: 'sess1' } });
  });

  it('revokeOthers removes the other devices\' tokens but keeps the current session\'s', async () => {
    const { prisma, service } = setup();
    await service.revokeOthers('u1', 'keep', 'password_changed', NOW);
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', OR: [{ sessionId: null }, { sessionId: { not: 'keep' } }] },
    });
  });
});

describe('helpers', () => {
  it('kindAllows rider: any non-staff account', () => {
    expect(kindAllows('rider', UserRole.USER)).toBe(true);
    expect(kindAllows('rider', UserRole.PLACE_OWNER)).toBe(true);
    expect(kindAllows('rider', UserRole.ADMIN)).toBe(false);
    expect(kindAllows('rider', UserRole.DATA_ENTRY)).toBe(false);
  });

  it('revokeOthers keeps the named session', async () => {
    const { prisma, service } = setup();
    await service.revokeOthers('u1', 'keep', 'password_changed', NOW);
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null, id: { not: 'keep' } },
      data: { revokedAt: NOW, revokeReason: 'password_changed' },
    });
  });

  it('kindAllows', () => {
    expect(kindAllows('staff', UserRole.ADMIN)).toBe(true);
    expect(kindAllows('staff', UserRole.DATA_ENTRY)).toBe(true);
    expect(kindAllows('staff', UserRole.PLACE_OWNER)).toBe(false);
    expect(kindAllows('owner', UserRole.PLACE_OWNER)).toBe(true);
    expect(kindAllows('owner', UserRole.USER)).toBe(true);
    expect(kindAllows('owner', UserRole.ADMIN)).toBe(false);
    expect(kindAllows('owner', UserRole.DATA_ENTRY)).toBe(false);
    expect(kindAllows('other', UserRole.ADMIN)).toBe(false);
  });

  it('durationMs', () => {
    expect(durationMs('15m')).toBe(900_000);
    expect(durationMs('7d')).toBe(604_800_000);
    expect(durationMs('30s')).toBe(30_000);
    expect(() => durationMs('soon')).toThrow();
  });
});
