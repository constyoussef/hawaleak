import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { PrismaService } from '../../../prisma.service'
import { roleHas } from '../../auth/permissions'
import { aiError } from '../ai-error'
import { AI_TOOL_KEY, type AiCaller } from './ai-tool.decorator'
import { AiToolTokenService, type AiToolName } from './tool-token'

const notAllowed = (status: 401 | 403) =>
  aiError(status, 'TOOL_NOT_ALLOWED', 'Tool call not allowed')

interface InternalReq {
  headers: Record<string, string | string[] | undefined>
  aiCaller?: AiCaller
}

/** Calls one run may make before `TOOL_RATE_LIMITED` (above `AI_MAX_TOOL_CALLS` times attempts). */
export const MAX_CALLS_PER_RUN = 40
/** How long a user's still-valid answer is reused, so a burst of calls costs one query. */
export const USER_CHECK_TTL_MS = 5000

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * Guards `/internal/ai-tools/*`: the caller is the AI service, holding a
 * tool token minted for one run. No `JwtAuthGuard` here. In order: not
 * through the proxy (404), token, run header, tool in the token, the user is
 * still valid (exists, not deleted, holds `ai.use`; 5 s cache), per-run call
 * ceiling (in memory, per process, dropped when the token expires).
 */
@Injectable()
export class InternalAiGuard implements CanActivate {
  private readonly users = new Map<string, { ok: boolean; until: number }>()
  private readonly runs = new Map<string, { calls: number; expiresAt: number }>()

  constructor(
    private readonly tokens: AiToolTokenService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  private async userStillValid(userId: string): Promise<boolean> {
    const now = Date.now()
    const hit = this.users.get(userId)
    if (hit && hit.until > now) return hit.ok
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, deletedAt: true },
    })
    const ok = !!user && !user.deletedAt && roleHas(user.role, 'ai.use')
    if (this.users.size > 5000) for (const [k, v] of this.users) if (v.until <= now) this.users.delete(k)
    this.users.set(userId, { ok, until: now + USER_CHECK_TTL_MS })
    return ok
  }

  /** Counts a call for the run; false when the run is over its ceiling. */
  private countRunCall(runId: string, expSeconds: number): boolean {
    const now = Date.now()
    if (this.runs.size > 1000) for (const [k, v] of this.runs) if (v.expiresAt <= now) this.runs.delete(k)
    const entry = this.runs.get(runId)
    if (!entry || entry.expiresAt <= now) {
      this.runs.set(runId, { calls: 1, expiresAt: expSeconds * 1000 })
      return true
    }
    entry.calls += 1
    return entry.calls <= MAX_CALLS_PER_RUN
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<InternalReq>()
    // 1. Not through the proxy: a request that passed nginx carries these.
    if (
      req.headers['x-forwarded-for'] !== undefined ||
      req.headers['x-real-ip'] !== undefined
    ) {
      throw new NotFoundException()
    }
    // 2. Token.
    const auth = one(req.headers.authorization)
    const m = auth ? /^Bearer (\S+)$/.exec(auth) : null
    if (!m) throw notAllowed(401)
    let claims
    try {
      claims = this.tokens.verify(m[1])
    } catch {
      throw notAllowed(401)
    }
    if (!claims.sub || !claims.run || !Array.isArray(claims.tools))
      throw notAllowed(401)
    // 3. Run header.
    if (one(req.headers['x-ai-run-id']) !== claims.run) throw notAllowed(403)
    // 4. Tool allowed.
    const tool = this.reflector.getAllAndOverride<AiToolName | undefined>(
      AI_TOOL_KEY,
      [context.getHandler(), context.getClass()],
    )
    if (!tool || !claims.tools.includes(tool)) throw notAllowed(403)
    // 5. User still valid: exists, not deleted, holds `ai.use`.
    if (!(await this.userStillValid(claims.sub))) throw notAllowed(403)
    // 6. Per-run ceiling.
    if (!this.countRunCall(claims.run, claims.exp))
      throw aiError(429, 'TOOL_RATE_LIMITED', 'Too many tool calls in this run')
    req.aiCaller = {
      kind: 'ai',
      userId: claims.sub,
      runId: claims.run,
      conversationId: claims.conv,
      tool,
    }
    return true
  }
}
