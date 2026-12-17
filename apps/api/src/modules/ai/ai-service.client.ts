import { Injectable, Logger } from '@nestjs/common'
import { aiRequestTimeoutMs, aiServiceUrl } from './ai-config'

/** How long a health answer is reused. Short on failure so recovery shows quickly. */
export const PROBE_OK_TTL_MS = 5_000
export const PROBE_FAIL_TTL_MS = 2_000
/** The probe is a liveness check: it must never hold a request for long. */
export const PROBE_TIMEOUT_MS = 1_500

/**
 * HTTP client to the AI service (Node's built-in fetch, no new dependency).
 * Phase 1 only probes `/healthz`; the proxy calls arrive with the routes.
 * Nothing in the core calls this: only `/ai/*` routes ask it.
 */
@Injectable()
export class AiServiceClient {
  private readonly log = new Logger('AiServiceClient')
  private cached: { ok: boolean; until: number } | null = null
  private inflight: Promise<boolean> | null = null

  /** Whether the AI service answered `/healthz` with 2xx recently. Never throws. */
  async isAvailable(now: number = Date.now()): Promise<boolean> {
    if (this.cached && now < this.cached.until) return this.cached.ok
    // One probe at a time: a burst of requests shares the same answer.
    this.inflight ??= this.probe().finally(() => (this.inflight = null))
    return this.inflight
  }

  private async probe(): Promise<boolean> {
    const base = aiServiceUrl()
    let ok = false
    if (base) {
      try {
        const res = await fetch(`${base}/healthz`, {
          signal: AbortSignal.timeout(Math.min(PROBE_TIMEOUT_MS, aiRequestTimeoutMs())),
        })
        ok = res.ok
      } catch {
        ok = false
      }
    }
    if (this.cached?.ok !== ok) this.log.warn(`AI service is ${ok ? 'reachable' : 'unreachable'}`)
    this.cached = { ok, until: Date.now() + (ok ? PROBE_OK_TTL_MS : PROBE_FAIL_TTL_MS) }
    return ok
  }
}
