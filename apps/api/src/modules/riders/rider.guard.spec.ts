import 'reflect-metadata'
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import { AllowMustChangePassword, PASSWORD_CHANGE_REQUIRED, RiderGuard } from './rider.guard'

class Routes {
  @AllowMustChangePassword()
  password() {}
  other() {}
}

function setup(profile: Record<string, unknown> | null) {
  const prisma = { riderProfile: { findUnique: jest.fn().mockResolvedValue(profile) } }
  const guard = new RiderGuard(prisma as never, new Reflector())
  const run = (handler: () => void, user?: Record<string, unknown>) => {
    const req: { user?: unknown; rider?: unknown } = { user }
    const ctx = {
      getHandler: () => handler,
      getClass: () => Routes,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext
    return { req, result: guard.canActivate(ctx) }
  }
  return { prisma, run }
}

const token = (over: Record<string, unknown> = {}) => ({ sub: 'u1', role: UserRole.USER, aud: 'delivery', sid: 's1', ...over })
const active = (over: Record<string, unknown> = {}) => ({
  id: 'r1', userId: 'u1', displayName: 'Rider', status: 'ACTIVE', mustChangePassword: false, ...over,
})

describe('RiderGuard', () => {
  const r = new Routes()

  it('admits an ACTIVE rider with a delivery token and exposes the rider', async () => {
    const { run } = setup(active())
    const { req, result } = run(r.other, token())
    await expect(result).resolves.toBe(true)
    expect(req.rider).toEqual({ id: 'r1', userId: 'u1', displayName: 'Rider', mustChangePassword: false })
  })

  it('accepts an aud array that names delivery', async () => {
    const { run } = setup(active())
    await expect(run(r.other, token({ aud: ['delivery'] })).result).resolves.toBe(true)
  })

  it.each(['app', 'business', 'admin', undefined])('refuses a %p token with a 401 without touching the database', async (aud) => {
    const { prisma, run } = setup(active())
    await expect(run(r.other, token({ aud })).result).rejects.toThrow(UnauthorizedException)
    expect(prisma.riderProfile.findUnique).not.toHaveBeenCalled()
  })

  it('refuses a request with no user, and a token with no session', async () => {
    const { run } = setup(active())
    await expect(run(r.other).result).rejects.toThrow(UnauthorizedException)
    await expect(run(r.other, token({ sid: undefined })).result).rejects.toThrow(UnauthorizedException)
  })

  it.each(['SUSPENDED', 'PENDING'])('refuses a %p rider on the next call, token still alive (401)', async (status) => {
    const { run } = setup(active({ status }))
    await expect(run(r.other, token()).result).rejects.toThrow(UnauthorizedException)
  })

  it('refuses a delivery token whose account has no rider profile (401)', async () => {
    const { run } = setup(null)
    await expect(run(r.other, token()).result).rejects.toThrow(UnauthorizedException)
  })

  it('refuses a DELETED rider and a rider with deletedAt set (401)', async () => {
    await expect(setup(active({ status: 'DELETED' })).run(r.other, token()).result).rejects.toThrow(UnauthorizedException)
    await expect(setup(active({ deletedAt: new Date() })).run(r.other, token()).result).rejects.toThrow(UnauthorizedException)
  })

  it('checks the profile on every call, so a mid-session suspension takes effect at once', async () => {
    const { prisma, run } = setup(active())
    await expect(run(r.other, token()).result).resolves.toBe(true)
    prisma.riderProfile.findUnique.mockResolvedValue(active({ status: 'SUSPENDED' }))
    await expect(run(r.other, token()).result).rejects.toThrow(UnauthorizedException)
    expect(prisma.riderProfile.findUnique).toHaveBeenCalledTimes(2)
  })

  describe('mustChangePassword', () => {
    it('refuses ordinary rider routes with a 403 PASSWORD_CHANGE_REQUIRED', async () => {
      const { run } = setup(active({ mustChangePassword: true }))
      const err = await run(r.other, token()).result.catch((e) => e)
      expect(err).toBeInstanceOf(ForbiddenException)
      expect((err as ForbiddenException).getResponse()).toMatchObject({ statusCode: 403, code: PASSWORD_CHANGE_REQUIRED })
    })

    it('lets the password-change route through', async () => {
      const { run } = setup(active({ mustChangePassword: true }))
      await expect(run(r.password, token()).result).resolves.toBe(true)
    })

    it('does not ask a rider who already changed it', async () => {
      const { run } = setup(active({ mustChangePassword: false }))
      await expect(run(r.other, token()).result).resolves.toBe(true)
    })

    it('still gives a suspended rider a 401, not the 403', async () => {
      const { run } = setup(active({ status: 'SUSPENDED', mustChangePassword: true }))
      await expect(run(r.other, token()).result).rejects.toThrow(UnauthorizedException)
    })
  })
})
