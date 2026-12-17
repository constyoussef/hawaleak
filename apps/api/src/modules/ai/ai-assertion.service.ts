import { Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { randomUUID } from 'crypto'
import {
  AI_ISSUER,
  AI_SERVICE_AUDIENCE,
  ASSERTION_TTL_S,
  requireSecret,
} from './ai-config'

export interface AiAssertionClaims {
  iss: 'hawaleak-api'
  aud: 'hawaleak-ai'
  sub: string // User.id
  sid: string // session id
  locale: 'ar' | 'en'
  rid: string // request id
  jti: string
  iat: number
  exp: number // iat + 60
}

/**
 * Signs the 60 s assertion that tells FastAPI who the user is. HS256 with an
 * explicit `AI_SERVICE_SECRET` on every call, so `JWT_SECRET` can never
 * verify it (and the app's tokens never verify as one).
 */
@Injectable()
export class AiAssertionService {
  private readonly jwt = new JwtService()

  sign(
    user: { sub: string; sid?: string },
    locale: 'ar' | 'en',
    rid: string,
  ): string {
    return this.jwt.sign(
      { sub: user.sub, sid: user.sid ?? 'none', locale, rid },
      {
        secret: requireSecret('AI_SERVICE_SECRET'),
        algorithm: 'HS256',
        issuer: AI_ISSUER,
        audience: AI_SERVICE_AUDIENCE,
        expiresIn: ASSERTION_TTL_S,
        jwtid: randomUUID(),
      },
    )
  }
}
