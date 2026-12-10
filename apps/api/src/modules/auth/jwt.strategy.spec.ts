import { UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy.validate', () => {
  const config = { getOrThrow: () => 'secret' };
  const sessions = { check: jest.fn() };
  const strategy = new JwtStrategy(config as never, sessions as never);

  beforeEach(() => jest.clearAllMocks());

  it('accepts tokens issued before sessions existed, unchanged', async () => {
    const payload = { sub: 'u1', role: UserRole.ADMIN, email: 'a@b.test' };
    await expect(strategy.validate(payload)).resolves.toBe(payload);
    expect(sessions.check).not.toHaveBeenCalled();
  });

  it('uses the current role from the session, not the one in the token', async () => {
    sessions.check.mockResolvedValue({ role: UserRole.DATA_ENTRY });
    await expect(strategy.validate({ sub: 'u1', role: UserRole.ADMIN, sid: 's1' })).resolves.toEqual({
      sub: 'u1',
      role: UserRole.DATA_ENTRY,
      sid: 's1',
    });
    expect(sessions.check).toHaveBeenCalledWith('s1');
  });

  it('rejects a token whose session has ended', async () => {
    sessions.check.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u1', role: UserRole.ADMIN, sid: 's1' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
