import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { NotFoundException } from '@nestjs/common'
import { aiError } from '../ai-error'
import { AI_TOOL_KEY, type AiCaller } from './ai-tool.decorator'
import { AiToolTokenService, type AiToolName } from './tool-token'

const notAllowed = (status: 401 | 403) =>
  aiError(status, 'TOOL_NOT_ALLOWED', 'Tool call not allowed')

interface InternalReq {
  headers: Record<string, string | string[] | undefined>
  aiCaller?: AiCaller
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * Guards `/internal/ai-tools/*`: the caller is the AI service, holding a
 * tool token minted for one run. No `JwtAuthGuard` here.
 *
 * Skeleton (Phase 1): proxy-header check, token verification, run header,
 * tool in token. Still to build with the tools (later phase): the user-still-
 * valid check (exists, not deleted, holds `ai.use`, 5 s cache) and the
 * per-run call ceiling (40, `TOOL_RATE_LIMITED`).
 */
@Injectable()
export class InternalAiGuard implements CanActivate {
  constructor(
    private readonly tokens: AiToolTokenService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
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
