import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common'
import { type Observable, tap } from 'rxjs'
import type { JwtPayload } from '../auth/jwt-payload'
import { retryAfterOf } from './ai-error'
import { requestIdOf } from './ai-request-id'
import type { AiCaller } from './internal/ai-tool.decorator'

interface Req {
  method: string
  route?: { path?: string }
  url: string
  headers: Record<string, string | string[] | undefined>
  user?: JwtPayload
  aiCaller?: AiCaller
  aiRequestId?: string
}

/**
 * Sets `X-Request-Id` on the response and logs one line per AI request:
 * request id, route, user id (the cuid), status, latency. Never the body,
 * query text, coordinates, tokens or secrets.
 */
@Injectable()
export class AiRequestLogInterceptor implements NestInterceptor {
  private readonly log = new Logger('Ai')

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp()
    const req = http.getRequest<Req>()
    const res = http.getResponse<{
      setHeader(k: string, v: string): void
      statusCode: number
      headersSent?: boolean
    }>()
    const requestId = requestIdOf(req)
    res.setHeader('X-Request-Id', requestId)
    const started = Date.now()
    const line = (status: number, code?: string) => {
      const userId = req.user?.sub ?? req.aiCaller?.userId ?? '-'
      const run = req.aiCaller?.runId ? ` runId=${req.aiCaller.runId}` : ''
      this.log.log(
        `requestId=${requestId} ${req.method} ${req.route?.path ?? req.url.split('?')[0]} userId=${userId}${run} status=${status}${code ? ` code=${code}` : ''} ms=${Date.now() - started}`,
      )
    }
    return next.handle().pipe(
      tap({
        next: () => line(res.statusCode),
        error: (e: unknown) => {
          const retryAfter = retryAfterOf(e)
          if (retryAfter && !res.headersSent)
            res.setHeader('Retry-After', retryAfter)
          const status = e instanceof HttpException ? e.getStatus() : 500
          const body =
            e instanceof HttpException
              ? (e.getResponse() as { code?: string })
              : {}
          line(status, typeof body === 'object' ? body.code : undefined)
        },
      }),
    )
  }
}
