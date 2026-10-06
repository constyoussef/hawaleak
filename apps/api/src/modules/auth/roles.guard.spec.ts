import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const guard = new RolesGuard(reflector);

  const contextFor = (user?: { role: UserRole }) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  const requireRoles = (roles?: UserRole[]) =>
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(roles);

  it('allows any request when no roles are required', () => {
    requireRoles(undefined);
    expect(guard.canActivate(contextFor())).toBe(true);
  });

  it('denies when there is no authenticated user', () => {
    requireRoles([UserRole.ADMIN]);
    expect(guard.canActivate(contextFor())).toBe(false);
  });

  it('denies a role outside the required set', () => {
    requireRoles([UserRole.ADMIN]);
    expect(guard.canActivate(contextFor({ role: UserRole.DATA_ENTRY }))).toBe(
      false,
    );
  });

  it('allows a role inside the required set', () => {
    requireRoles([UserRole.ADMIN, UserRole.DATA_ENTRY]);
    expect(guard.canActivate(contextFor({ role: UserRole.DATA_ENTRY }))).toBe(
      true,
    );
  });
});
