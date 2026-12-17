import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import type { JwtPayload } from '../auth/jwt-payload'
import { aiError } from './ai-error'

/**
 * The assistant is for the consumer app only: the token `aud` must be
 * `app`. `PermissionGuard` alone also admits `business` and `admin` tokens
 * for a held permission, so this guard closes that gap. Runs after
 * JwtAuthGuard and PermissionGuard.
 */
@Injectable()
export class AiAudienceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<{ user?: JwtPayload }>().user
    const aud = user?.aud
    const isApp = Array.isArray(aud)
      ? aud.length === 1 && aud[0] === 'app'
      : aud === 'app'
    if (!isApp)
      throw aiError(
        403,
        'AI_AUDIENCE_NOT_ALLOWED',
        'The assistant is available in the Hawaleak app only',
      )
    return true
  }
}
