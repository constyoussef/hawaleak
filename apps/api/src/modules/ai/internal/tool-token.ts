import { Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { randomUUID } from 'crypto'
import {
  AI_ISSUER,
  AI_TOOLS_AUDIENCE,
  TOOL_TOKEN_GRACE_S,
  TOOL_TOKEN_MAX_TTL_S,
  aiRunDeadlineS,
  requireSecret,
} from '../ai-config'

export const AI_TOOL_NAMES = [
  'places.search',
  'places.nearby',
  'places.details',
  'categories.list',
  'areas.resolve',
] as const // catalog.search is added only when BL4c ships
export type AiToolName = (typeof AI_TOOL_NAMES)[number]

export interface AiToolTokenClaims {
  iss: 'hawaleak-api'
  aud: 'hawaleak-api-internal'
  sub: string // user id
  run: string // run id
  conv: string // conversation id
  tools: AiToolName[]
  jti: string
  iat: number
  exp: number // run deadline + 30 s, at most 90 s from now
}

/** Seconds a tool token lives: the run deadline plus 30 s, never more than 90. */
export const toolTokenTtlS = (env: NodeJS.ProcessEnv = process.env) =>
  Math.min(aiRunDeadlineS(env) + TOOL_TOKEN_GRACE_S, TOOL_TOKEN_MAX_TTL_S)

/**
 * Mints and verifies the per-run tool token (`AI_TOOLS_SECRET`). Explicit
 * secret, algorithm, issuer and audience on every call: nothing signed with
 * `JWT_SECRET` or `AI_SERVICE_SECRET` verifies here.
 */
@Injectable()
export class AiToolTokenService {
  private readonly jwt = new JwtService()

  mint(input: { userId: string; runId: string; conversationId: string; tools?: readonly AiToolName[] }): string {
    return this.jwt.sign(
      { run: input.runId, conv: input.conversationId, tools: [...(input.tools ?? AI_TOOL_NAMES)] },
      {
        secret: requireSecret('AI_TOOLS_SECRET'),
        algorithm: 'HS256',
        issuer: AI_ISSUER,
        audience: AI_TOOLS_AUDIENCE,
        subject: input.userId,
        expiresIn: toolTokenTtlS(),
        jwtid: randomUUID(),
      },
    )
  }

  /** Throws if the token is missing a valid signature, issuer, audience or is expired (5 s leeway). */
  verify(token: string): AiToolTokenClaims {
    return this.jwt.verify<AiToolTokenClaims>(token, {
      secret: requireSecret('AI_TOOLS_SECRET'),
      algorithms: ['HS256'],
      issuer: AI_ISSUER,
      audience: AI_TOOLS_AUDIENCE,
      clockTolerance: 5,
    })
  }
}
