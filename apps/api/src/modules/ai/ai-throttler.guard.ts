import { ExecutionContext, Injectable } from '@nestjs/common'
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler'
import type { JwtPayload } from '../auth/jwt-payload'
import { aiError } from './ai-error'

/** Per-account throttling: many users share an IP behind a carrier NAT. */
@Injectable()
export class AiUserThrottlerGuard extends ThrottlerGuard {
  // JwtAuthGuard has already run, so req.user is set. Fall back to the IP if not.
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as JwtPayload | undefined
    return user?.sub ? `ai:user:${user.sub}` : `ai:ip:${String(req.ip)}`
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const res = context
      .switchToHttp()
      .getResponse<{ setHeader(k: string, v: string): void }>()
    res.setHeader(
      'Retry-After',
      String(
        Math.max(1, Math.ceil(detail.timeToBlockExpire || detail.timeToExpire)),
      ),
    )
    throw aiError(
      429,
      'AI_RATE_LIMITED',
      'Too many messages. Try again in a moment.',
    )
  }
}
