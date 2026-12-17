import { Injectable, Logger } from '@nestjs/common'
import { randomUUID } from 'crypto'
import { aiRequestTimeoutMs, aiServiceUrl } from './ai-config'
import { AiAssertionService } from './ai-assertion.service'
import { aiUnavailable, mapUpstreamError } from './ai-error'

/** Time to the response headers of a stream. After that there is no total timeout (a run lasts up to its deadline). */
export const STREAM_HEADER_TIMEOUT_MS = 10_000
/** Five failed calls in a row open the breaker; it answers 503 at once for this long. */
export const BREAKER_THRESHOLD = 5
export const BREAKER_OPEN_MS = 10_000
/** The delete call may wait for FastAPI to cancel active runs (up to 5 s there). */
const DELETE_TIMEOUT_MS = 15_000
const DELETE_BACKOFF_MS = [500, 1_000, 2_000]

export interface AiCaller {
  sub: string
  sid?: string
}

export interface GatewayRequest {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  /** Built by the controllers from a fixed list of FastAPI routes, never from user input. Ids are uuid-checked first. */
  path: string
  user: AiCaller
  locale: 'ar' | 'en'
  requestId: string
  query?: Record<string, string | number | undefined>
  body?: unknown
  /** Extra request headers (`Idempotency-Key`, `Last-Event-ID`, `X-AI-Part-Versions`, `traceparent`). */
  headers?: Record<string, string | undefined>
}

export interface GatewayJson {
  status: number
  /** Parsed JSON body; `undefined` for 204. */
  body: unknown
}

export interface GatewayStream {
  response: Response
  /** Aborts our read of the upstream. It never cancels the run. */
  abort: () => void
}

/**
 * HTTP client to FastAPI: plain JSON calls and the stream open. Node's
 * built-in fetch; the only host it can reach is `AI_SERVICE_URL`. A small
 * circuit breaker answers 503 at once while the service is down, so a dead
 * service does not tie up requests.
 */
@Injectable()
export class AiGatewayService {
  private readonly log = new Logger('AiGateway')
  private failures = 0
  private openUntil = 0

  constructor(private readonly assertions: AiAssertionService) {}

  private base(): string {
    const base = aiServiceUrl()
    if (!base) throw aiUnavailable()
    return base
  }

  private url(req: GatewayRequest): string {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(req.query ?? {}))
      if (v !== undefined) qs.set(k, String(v))
    const q = qs.toString()
    return `${this.base()}${req.path}${q ? `?${q}` : ''}`
  }

  private headers(req: GatewayRequest, accept: string): Record<string, string> {
    const h: Record<string, string> = {
      Authorization: `Bearer ${this.assertions.sign(req.user, req.locale, req.requestId)}`,
      'X-Request-Id': req.requestId,
      Accept: accept,
    }
    if (req.body !== undefined) h['Content-Type'] = 'application/json'
    for (const [k, v] of Object.entries(req.headers ?? {})) if (v) h[k] = v
    return h
  }

  private checkBreaker(now = Date.now()) {
    if (now < this.openUntil) throw aiUnavailable()
  }

  private record(ok: boolean, now = Date.now()) {
    if (ok) {
      this.failures = 0
      return
    }
    this.failures++
    if (this.failures >= BREAKER_THRESHOLD) {
      this.openUntil = now + BREAKER_OPEN_MS
      this.failures = 0
      this.log.error(
        `AI service failed ${BREAKER_THRESHOLD} calls in a row; answering 503 for ${BREAKER_OPEN_MS / 1000}s`,
      )
    }
  }

  /** A failure to log and to turn into the app's error. Never returns. */
  private async fail(res: Response, req: GatewayRequest): Promise<never> {
    const text = await res.text().catch(() => '')
    const f = mapUpstreamError(res.status, text, res.headers.get('retry-after'))
    if (f.unhealthy) this.record(false)
    if (
      res.status === 401 ||
      res.status === 403 ||
      res.status === 422 ||
      res.status >= 500
    )
      this.log.error(
        `requestId=${req.requestId} ${req.method} ${req.path} upstream ${f.logReason}`,
      )
    else
      this.log.debug(
        `requestId=${req.requestId} ${req.method} ${req.path} upstream ${f.logReason}`,
      )
    throw f.error
  }

  /** A JSON call. Throws the app's error for any non-2xx or network failure. */
  async json(
    req: GatewayRequest,
    timeoutMs: number = aiRequestTimeoutMs(),
  ): Promise<GatewayJson> {
    this.checkBreaker()
    let res: Response
    try {
      res = await fetch(this.url(req), {
        method: req.method,
        headers: this.headers(req, 'application/json'),
        body: req.body === undefined ? undefined : JSON.stringify(req.body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (e) {
      this.record(false)
      this.log.warn(
        `requestId=${req.requestId} ${req.method} ${req.path} unreachable: ${(e as Error).name}`,
      )
      throw aiUnavailable()
    }
    if (!res.ok) return this.fail(res, req)
    this.record(true)
    if (res.status === 204) return { status: 204, body: undefined }
    try {
      return { status: res.status, body: await res.json() }
    } catch {
      this.log.error(
        `requestId=${req.requestId} ${req.method} ${req.path} upstream answered unreadable JSON`,
      )
      throw aiUnavailable()
    }
  }

  /**
   * Opens an SSE call. Resolves with the live response once the headers are
   * in; a non-2xx (before any stream) is thrown as the app's JSON error.
   */
  async openStream(req: GatewayRequest): Promise<GatewayStream> {
    this.checkBreaker()
    const controller = new AbortController()
    const headerTimer = setTimeout(
      () => controller.abort(),
      STREAM_HEADER_TIMEOUT_MS,
    )
    let res: Response
    try {
      res = await fetch(this.url(req), {
        method: req.method,
        headers: this.headers(req, 'text/event-stream'),
        body: req.body === undefined ? undefined : JSON.stringify(req.body),
        signal: controller.signal,
      })
    } catch (e) {
      this.record(false)
      this.log.warn(
        `requestId=${req.requestId} ${req.method} ${req.path} unreachable: ${(e as Error).name}`,
      )
      throw aiUnavailable()
    } finally {
      clearTimeout(headerTimer)
    }
    if (!res.ok) return this.fail(res, req)
    if (
      !res.body ||
      !(res.headers.get('content-type') ?? '')
        .toLowerCase()
        .startsWith('text/event-stream')
    ) {
      controller.abort()
      this.record(false)
      this.log.error(
        `requestId=${req.requestId} ${req.method} ${req.path} upstream answered ${res.status} without a stream`,
      )
      throw aiUnavailable()
    }
    this.record(true)
    return { response: res, abort: () => controller.abort() }
  }

  /**
   * Deletes every AI row of a user (account deletion, ADR-062). Three tries
   * with 0.5, 1 and 2 s of backoff; never throws. Returns whether it worked.
   */
  async deleteUserData(
    userId: string,
    sid?: string,
    sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
  ): Promise<boolean> {
    const requestId = randomUUID()
    for (let attempt = 0; attempt < DELETE_BACKOFF_MS.length + 1; attempt++) {
      try {
        await this.json(
          {
            method: 'DELETE',
            path: `/v1/users/${encodeURIComponent(userId)}/data`,
            // Account deletion only: sets the 24 h tombstone and purges cost counters. The user's own delete-all never sends it.
            query: { accountDeleted: 'true' },
            user: { sub: userId, sid },
            locale: 'ar',
            requestId,
          },
          DELETE_TIMEOUT_MS,
        )
        return true
      } catch (e) {
        if (attempt === DELETE_BACKOFF_MS.length) {
          this.log.warn(
            `requestId=${requestId} AI data of user ${userId} was not deleted after ${attempt + 1} tries (${e instanceof Error ? e.message : 'error'}); the daily reconcile job will retry`,
          )
          return false
        }
        await sleep(DELETE_BACKOFF_MS[attempt])
      }
    }
    return false
  }
}
