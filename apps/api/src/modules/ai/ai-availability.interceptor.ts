import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common'
import type { Observable } from 'rxjs'
import { aiError } from './ai-error'
import { AiServiceClient } from './ai-service.client'

/**
 * Runs after the guards (flag, sign-in, permission, audience), so a caller
 * who may not use the assistant never learns whether it is up. While the AI
 * service is unreachable every public `/ai/*` route answers 503
 * `AI_UNAVAILABLE`. Only AI routes use it; the core never does.
 */
@Injectable()
export class AiAvailabilityInterceptor implements NestInterceptor {
  constructor(private readonly client: AiServiceClient) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    if (!(await this.client.isAvailable())) {
      context
        .switchToHttp()
        .getResponse<{ setHeader(k: string, v: string): void }>()
        .setHeader('Retry-After', '5')
      throw aiError(
        503,
        'AI_UNAVAILABLE',
        'The assistant is not available right now',
      )
    }
    return next.handle()
  }
}
