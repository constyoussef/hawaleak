import 'reflect-metadata'
import { ExecutionContext, HttpException, NotFoundException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { UserRole } from '@prisma/client'
import type { PrismaService } from '../../../prisma.service'
import { AiToolsController } from './ai-tools.controller'
import { InternalAiGuard, MAX_CALLS_PER_RUN } from './internal-ai.guard'
import { AiToolTokenService, toolTokenTtlS, type AiToolTokenClaims } from './tool-token'

const SECRET = 't'.repeat(32)

describe('tool token and InternalAiGuard', () => {
  const saved = { ...process.env }
  beforeEach(() => {
    process.env.AI_TOOLS_SECRET = SECRET
    process.env.JWT_SECRET = 'j'.repeat(40)
    delete process.env.AI_RUN_DEADLINE_S
  })
  afterEach(() => {
    process.env = { ...saved }
  })
  const tokens = new AiToolTokenService()
  const findUnique = jest.fn()
  const prisma = { user: { findUnique } } as unknown as PrismaService
  let guard: InternalAiGuard
  beforeEach(() => {
    findUnique.mockReset().mockResolvedValue({ role: UserRole.USER, deletedAt: null })
    guard = new InternalAiGuard(tokens, new Reflector(), prisma)
  })
  const jwt = new JwtService()

  const ctx = (headers: Record<string, string>, handler: object = AiToolsController.prototype.placesSearch) => {
    const req: { headers: Record<string, string>; aiCaller?: unknown } = { headers }
    return {
      req,
      c: {
        getHandler: () => handler,
        getClass: () => AiToolsController,
        switchToHttp: () => ({ getRequest: () => req }),
      } as unknown as ExecutionContext,
    }
  }
  const mint = (tools?: Parameters<AiToolTokenService['mint']>[0]['tools']) =>
    tokens.mint({ userId: 'user1', runId: 'run1', conversationId: 'conv1', tools })
  const bearer = (t: string) => ({ authorization: `Bearer ${t}`, 'x-ai-run-id': 'run1' })
  const status = async (fn: () => unknown) => {
    try {
      await fn()
    } catch (e) {
      if (e instanceof HttpException) return [e.getStatus(), (e.getResponse() as { code?: string }).code]
      throw e
    }
    return 'ok'
  }

  it('mints the claims the spec lists, aud hawaleak-api-internal, run deadline + 30 s', () => {
    const c = jwt.verify<AiToolTokenClaims>(mint(), { secret: SECRET, algorithms: ['HS256'] })
    expect(c).toMatchObject({ iss: 'hawaleak-api', aud: 'hawaleak-api-internal', sub: 'user1', run: 'run1', conv: 'conv1' })
    expect(c.tools).toEqual(['places.search', 'places.nearby', 'places.details', 'categories.list', 'areas.resolve'])
    expect(c.exp - c.iat).toBe(70)
    expect(c.jti).toEqual(expect.any(String))
  })

  it('caps the lifetime at 90 s', () => {
    expect(toolTokenTtlS({ AI_RUN_DEADLINE_S: '600' })).toBe(90)
    expect(toolTokenTtlS({})).toBe(70)
  })

  it('admits a valid token and sets the caller', async () => {
    const { req, c } = ctx(bearer(mint()))
    await expect(guard.canActivate(c)).resolves.toBe(true)
    expect(req.aiCaller).toEqual({ kind: 'ai', userId: 'user1', runId: 'run1', conversationId: 'conv1', tool: 'places.search' })
  })

  it('401 for a missing or malformed Authorization header', async () => {
    await expect(status(() => guard.canActivate(ctx({ 'x-ai-run-id': 'run1' }).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
    await expect(status(() => guard.canActivate(ctx({ authorization: 'Basic abc', 'x-ai-run-id': 'run1' }).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
  })

  it('401 for a tampered token', async () => {
    const t = mint()
    const [h, p, s] = t.split('.')
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), sub: 'someone-else' })).toString('base64url')
    await expect(status(() => guard.canActivate(ctx(bearer(`${h}.${forged}.${s}`)).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
    await expect(status(() => guard.canActivate(ctx(bearer(`${t}x`)).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
  })

  it('401 for an expired token (past the 5 s leeway)', async () => {
    const old = jwt.sign(
      { run: 'run1', conv: 'c', tools: ['places.search'] },
      { secret: SECRET, algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-api-internal', subject: 'user1', expiresIn: -30 },
    )
    await expect(status(() => guard.canActivate(ctx(bearer(old)).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
  })

  it('401 for the wrong audience, the wrong key, or an app token signed with JWT_SECRET', async () => {
    const wrongAud = jwt.sign({ run: 'run1', tools: ['places.search'] }, { secret: SECRET, algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-ai', subject: 'user1', expiresIn: 60 })
    const wrongKey = jwt.sign({ run: 'run1', tools: ['places.search'] }, { secret: 'k'.repeat(32), algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-api-internal', subject: 'user1', expiresIn: 60 })
    const userJwt = jwt.sign({ sub: 'user1', role: 'USER' }, { secret: process.env.JWT_SECRET, audience: 'app', expiresIn: 60 })
    for (const t of [wrongAud, wrongKey, userJwt]) {
      await expect(status(() => guard.canActivate(ctx(bearer(t)).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
    }
  })

  it('401 for a token with alg none', async () => {
    const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const t = `${b({ alg: 'none', typ: 'JWT' })}.${b({ iss: 'hawaleak-api', aud: 'hawaleak-api-internal', sub: 'u', run: 'run1', tools: ['places.search'], exp: 9999999999 })}.`
    await expect(status(() => guard.canActivate(ctx(bearer(t)).c))).resolves.toEqual([401, 'TOOL_NOT_ALLOWED'])
  })

  it('403 when X-AI-Run-Id is missing or differs from the token run', async () => {
    const t = mint()
    await expect(status(() => guard.canActivate(ctx({ authorization: `Bearer ${t}` }).c))).resolves.toEqual([403, 'TOOL_NOT_ALLOWED'])
    await expect(status(() => guard.canActivate(ctx({ authorization: `Bearer ${t}`, 'x-ai-run-id': 'run2' }).c))).resolves.toEqual([403, 'TOOL_NOT_ALLOWED'])
  })

  it('403 when the route tool is not in the token', async () => {
    await expect(status(() => guard.canActivate(ctx(bearer(mint(['places.nearby']))).c))).resolves.toEqual([403, 'TOOL_NOT_ALLOWED'])
    await await expect(status(() => guard.canActivate(ctx(bearer(mint(['places.nearby'])), AiToolsController.prototype.placesNearby).c))).resolves.toBe('ok')
  })

  it('404 when the request passed a proxy', async () => {
    for (const h of ['x-forwarded-for', 'x-real-ip']) {
      await expect(guard.canActivate(ctx({ ...bearer(mint()), [h]: '1.2.3.4' }).c)).rejects.toThrow(NotFoundException)
    }
  })

  it('403 for a deleted user, an unknown user, or a role without ai.use', async () => {
    findUnique.mockResolvedValueOnce({ role: UserRole.USER, deletedAt: new Date() })
    await expect(status(() => guard.canActivate(ctx(bearer(mint())).c))).resolves.toEqual([403, 'TOOL_NOT_ALLOWED'])
    findUnique.mockReset().mockResolvedValue(null)
    const g2 = new InternalAiGuard(tokens, new Reflector(), prisma)
    await expect(status(() => g2.canActivate(ctx(bearer(mint())).c))).resolves.toEqual([403, 'TOOL_NOT_ALLOWED'])
    findUnique.mockReset().mockResolvedValue({ role: UserRole.ADMIN, deletedAt: null })
    const g3 = new InternalAiGuard(tokens, new Reflector(), prisma)
    await expect(status(() => g3.canActivate(ctx(bearer(mint())).c))).resolves.toEqual([403, 'TOOL_NOT_ALLOWED'])
  })

  it('checks the user once for a burst of calls (5 s cache)', async () => {
    const t = mint()
    for (let i = 0; i < 5; i++) await guard.canActivate(ctx(bearer(t)).c)
    expect(findUnique).toHaveBeenCalledTimes(1)
    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'user1' }, select: { role: true, deletedAt: true } })
  })

  it('429 TOOL_RATE_LIMITED from the 41st call of one run; another run is unaffected', async () => {
    const t = mint()
    for (let i = 0; i < MAX_CALLS_PER_RUN; i++) await guard.canActivate(ctx(bearer(t)).c)
    await expect(status(() => guard.canActivate(ctx(bearer(t)).c))).resolves.toEqual([429, 'TOOL_RATE_LIMITED'])
    const other = tokens.mint({ userId: 'user1', runId: 'run2', conversationId: 'c' })
    await expect(guard.canActivate(ctx({ authorization: `Bearer ${other}`, 'x-ai-run-id': 'run2' }).c)).resolves.toBe(true)
  })

  it('every tool route names its tool', () => {
    const tools = ['placesSearch', 'placesNearby', 'placeDetails', 'categoriesList', 'areasResolve'].map((k) =>
      Reflect.getMetadata('ai_tool_name', (AiToolsController.prototype as unknown as Record<string, object>)[k]),
    )
    expect(tools).toEqual(['places.search', 'places.nearby', 'places.details', 'categories.list', 'areas.resolve'])
  })
})
