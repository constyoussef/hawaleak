import { ExecutionContext, HttpException } from '@nestjs/common'
import { UserRole } from '@prisma/client'
import { roleHas, ADMIN_AUDIENCE_ONLY } from '../auth/permissions'
import { AiAudienceGuard } from './ai-audience.guard'
import { requestIdOf } from './ai-request-id'

describe('ai.use permission and audience', () => {
  it('USER and PLACE_OWNER hold it; staff do not', () => {
    expect(roleHas(UserRole.USER, 'ai.use')).toBe(true)
    expect(roleHas(UserRole.PLACE_OWNER, 'ai.use')).toBe(true)
    expect(roleHas(UserRole.ADMIN, 'ai.use')).toBe(false)
    expect(roleHas(UserRole.DATA_ENTRY, 'ai.use')).toBe(false)
    expect(ADMIN_AUDIENCE_ONLY.has('ai.use' as never)).toBe(false)
  })

  const ctx = (aud: unknown) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ user: { aud } }) }) }) as unknown as ExecutionContext
  it('only aud=app passes', () => {
    const g = new AiAudienceGuard()
    expect(g.canActivate(ctx('app'))).toBe(true)
    expect(g.canActivate(ctx(['app']))).toBe(true)
    for (const aud of ['business', 'admin', 'delivery', undefined, ['app', 'admin']]) {
      try {
        g.canActivate(ctx(aud))
        throw new Error('should refuse')
      } catch (e) {
        expect(e).toBeInstanceOf(HttpException)
        expect((e as HttpException).getStatus()).toBe(403)
        expect((e as HttpException).getResponse()).toMatchObject({ code: 'AI_AUDIENCE_NOT_ALLOWED' })
      }
    }
  })

  it('request id: keeps a uuid, replaces anything else, is stable per request', () => {
    const id = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b'
    expect(requestIdOf({ headers: { 'x-request-id': id } })).toBe(id)
    const bad = requestIdOf({ headers: { 'x-request-id': 'not-a-uuid' } })
    expect(bad).toMatch(/^[0-9a-f-]{36}$/)
    const req = { headers: {} }
    expect(requestIdOf(req)).toBe(requestIdOf(req))
  })
})
