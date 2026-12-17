import { decodeFrame } from './decode'
import { createSseParser } from './sseParser'
import { withTraceLabels } from './traceLabels'
import {
  isTerminal,
  type AiClientError,
  type AiStreamClient,
  type AiStreamEvent,
  type AiStreamHandle,
  type AiStreamHandlers,
  type OpenStreamParams,
  type ResumeStreamParams,
} from './types'

/**
 * The real stream client (expo-workspace-integration.md section 4,
 * streaming-protocol.md section 11). One `open` (POST the message) or
 * `resume` (GET the events) becomes one supervised stream:
 *
 *  - reads `id/event/data` frames, ignores heartbeats for state but counts
 *    any byte (heartbeat or comment) as liveness;
 *  - keeps the last event id; on network loss, a close with no terminal
 *    event, a bad frame, a gap, or 45 s of silence it reconnects with
 *    `GET /ai/runs/:id/events` + `Last-Event-ID`, bounded backoff;
 *  - never hands the same seq twice and never skips one;
 *  - stops on the terminal event, a fatal HTTP answer, 410 (the store
 *    recovers from history) or its own `close()`.
 */

export interface StreamResponse {
  ok: boolean
  status: number
  headers: { get: (name: string) => string | null }
  body: {
    getReader: () => {
      read: () => Promise<{ done: boolean; value?: Uint8Array }>
      cancel: () => Promise<void>
    }
  } | null
  text: () => Promise<string>
}

export type StreamFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<StreamResponse>

export interface StreamClientDeps {
  fetch: StreamFetch
  baseUrl: () => string
  /** A fresh access token (refreshes first when it is about to expire); null when signed out. `forceRefresh` after a 401. */
  getToken: (options?: { forceRefresh?: boolean }) => Promise<string | null>
  /** App-version headers, as every API call sends. */
  headers: () => Record<string, string>
  /** `<native>+<js build>`, for `clientContext`. */
  appVersion: () => string
  /** Silence before a connection counts as dead. The server sends a heartbeat every 15 s. */
  idleMs?: number
  /** Waits before reconnect attempts 1, 2, 3 ...; the last one repeats. */
  backoffMs?: readonly number[]
  maxAttempts?: number
  random?: () => number
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  now?: () => number
}

export const IDLE_MS = 45_000
export const BACKOFF_MS = [1000, 2000, 4000, 8000] as const
export const MAX_ATTEMPTS = 5

const defaultSleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const t = setTimeout(done, ms)
    function done() {
      clearTimeout(t)
      signal.removeEventListener('abort', done)
      resolve()
    }
    signal.addEventListener('abort', done)
  })

type Attach =
  | { kind: 'send'; params: OpenStreamParams }
  | { kind: 'events'; runId: string; afterSeq: number | null }

type Outcome =
  | { kind: 'terminal'; event: Extract<AiStreamEvent, { type: 'run.completed' | 'run.failed' }> }
  | { kind: 'retry'; error?: AiClientError }
  | { kind: 'expired' }
  | { kind: 'fatal'; error: AiClientError }
  | { kind: 'unauthorized' }
  | { kind: 'aborted' }

async function errorFrom(res: StreamResponse): Promise<AiClientError> {
  let code: string | null = null
  try {
    const parsed = JSON.parse(await res.text()) as { code?: unknown }
    if (typeof parsed.code === 'string') code = parsed.code
  } catch {
    // Not JSON (a proxy page): the status is all there is.
  }
  const after = Number(res.headers.get('retry-after'))
  return { status: res.status, code, retryAfterS: Number.isFinite(after) && after > 0 ? after : null }
}

export function createStreamClient(deps: StreamClientDeps): AiStreamClient {
  const idleMs = deps.idleMs ?? IDLE_MS
  const backoff = deps.backoffMs ?? BACKOFF_MS
  const maxAttempts = deps.maxAttempts ?? MAX_ATTEMPTS
  const random = deps.random ?? Math.random
  const sleep = deps.sleep ?? defaultSleep
  const now = deps.now ?? Date.now
  const handles = new Set<AiStreamHandle>()

  function start(attach: Attach, handlers: AiStreamHandlers): AiStreamHandle {
    const life = new AbortController()
    let ended = false
    let runId = attach.kind === 'events' ? attach.runId : null
    let lastSeq = attach.kind === 'events' ? (attach.afterSeq ?? 0) : 0
    let giveUpAt: number | null = null

    const finish = (end: Parameters<AiStreamHandlers['onEnd']>[0]) => {
      if (ended) return
      ended = true
      handles.delete(handle)
      handlers.onEnd(end)
    }

    const handle: AiStreamHandle = {
      close: () => {
        if (ended) return
        life.abort()
        finish({ kind: 'aborted' })
      },
    }
    handles.add(handle)

    /** One connection: send or attach, then read until it ends. */
    async function connect(token: string): Promise<Outcome> {
      const conn = new AbortController()
      const onLife = () => conn.abort()
      life.signal.addEventListener('abort', onLife)
      let timer: ReturnType<typeof setTimeout> | null = null
      const arm = () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          conn.abort()
        }, idleMs)
      }
      try {
        const headers: Record<string, string> = {
          ...deps.headers(),
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        }
        let url: string
        let init: { method: string; body?: string }
        if (runId === null && attach.kind === 'send') {
          const p = attach.params
          url = `${deps.baseUrl()}/ai/conversations/${p.conversationId}/messages`
          headers['Content-Type'] = 'application/json'
          headers['Idempotency-Key'] = p.idempotencyKey
          headers['Accept-Language'] = p.locale
          init = {
            method: 'POST',
            body: JSON.stringify({
              text: p.text,
              location: p.location,
              clientContext: { locale: p.locale, appVersion: deps.appVersion() },
            }),
          }
        } else {
          url = `${deps.baseUrl()}/ai/runs/${runId}/events`
          if (lastSeq > 0) headers['Last-Event-ID'] = `${runId}:${lastSeq}`
          init = { method: 'GET' }
        }

        arm()
        let res: StreamResponse
        try {
          res = await deps.fetch(url, { ...init, headers, signal: conn.signal })
        } catch {
          if (life.signal.aborted) return { kind: 'aborted' }
          return { kind: 'retry', error: { status: 0, code: null, retryAfterS: null } }
        }
        if (!res.ok) {
          const error = await errorFrom(res)
          if (error.status === 401) return { kind: 'unauthorized' }
          if (error.status === 410) return { kind: 'expired' }
          if (error.status >= 500) return { kind: 'retry', error }
          return { kind: 'fatal', error }
        }
        if (!(res.headers.get('content-type') ?? '').includes('text/event-stream') || !res.body)
          return { kind: 'retry', error: { status: res.status, code: null, retryAfterS: null } }

        handlers.onConnection?.('live', 0)
        const reader = res.body.getReader()
        const decoder = new TextDecoder('utf-8')
        const parser = createSseParser()
        arm()
        try {
          for (;;) {
            let chunk: { done: boolean; value?: Uint8Array }
            try {
              chunk = await reader.read()
            } catch {
              if (life.signal.aborted) return { kind: 'aborted' }
              return { kind: 'retry' }
            }
            if (chunk.done) return { kind: 'retry' } // closed with no terminal event
            arm() // any bytes, heartbeat or comment, are liveness
            if (!chunk.value) continue
            for (const frame of parser.push(decoder.decode(chunk.value, { stream: true }))) {
              const event = decodeFrame(frame)
              if (!event) return { kind: 'retry' } // a frame we cannot read: start over from the cursor
              if (event.type === 'heartbeat') continue
              if (runId === null) runId = event.runId
              else if (event.runId !== runId) continue
              if (event.seq > 0 && event.seq <= lastSeq) continue // already applied
              if (event.seq > lastSeq + 1) return { kind: 'retry' } // a hole: re-attach from lastSeq
              if (event.seq > 0) lastSeq = event.seq
              if (event.type === 'run.started')
                giveUpAt = Date.parse(event.payload.deadlineAt) + 30_000 || null
              handlers.onEvent(withTraceLabels(event))
              if (ended) return { kind: 'aborted' }
              if (isTerminal(event)) return { kind: 'terminal', event }
            }
          }
        } finally {
          reader.cancel().catch(() => undefined)
        }
      } finally {
        if (timer) clearTimeout(timer)
        life.signal.removeEventListener('abort', onLife)
      }
    }

    async function supervise() {
      let failures = 0
      let refreshed = false
      for (;;) {
        if (life.signal.aborted) return finish({ kind: 'aborted' })
        const token = await deps.getToken({ forceRefresh: false })
        if (life.signal.aborted) return finish({ kind: 'aborted' })
        if (!token) return finish({ kind: 'error', error: { status: 401, code: null, retryAfterS: null } })

        const before = lastSeq
        const out = await connect(token)
        if (out.kind === 'aborted') return finish({ kind: 'aborted' })
        if (out.kind === 'terminal') return finish({ kind: 'terminal', event: out.event })
        if (out.kind === 'expired') return finish({ kind: 'cursor_expired' })
        if (out.kind === 'fatal') return finish({ kind: 'error', error: out.error })
        if (out.kind === 'unauthorized') {
          // One refresh per connection: a second 401 means the session is over.
          if (refreshed) return finish({ kind: 'error', error: { status: 401, code: null, retryAfterS: null } })
          refreshed = true
          const next = await deps.getToken({ forceRefresh: true })
          if (!next) return finish({ kind: 'error', error: { status: 401, code: null, retryAfterS: null } })
          continue
        }
        refreshed = false

        // retry: the stream broke. Real progress resets the budget.
        failures = lastSeq > before ? 1 : failures + 1
        const tooLate = giveUpAt !== null && now() > giveUpAt
        if (failures > maxAttempts || tooLate) {
          if (runId === null) {
            return finish({
              kind: 'error',
              error: out.error ?? { status: 0, code: null, retryAfterS: null },
            })
          }
          return finish({ kind: 'lost' })
        }
        handlers.onConnection?.('reconnecting', failures)
        const base = backoff[Math.min(failures - 1, backoff.length - 1)] ?? 8000
        await sleep(Math.round(base * (0.8 + random() * 0.4)), life.signal)
      }
    }

    supervise().catch(() => finish({ kind: 'lost' }))
    return handle
  }

  return {
    open: (params, handlers) => start({ kind: 'send', params }, handlers),
    resume: (params: ResumeStreamParams, handlers) =>
      start({ kind: 'events', runId: params.runId, afterSeq: params.afterSeq }, handlers),
    close: () => {
      for (const h of [...handles]) h.close()
    },
  }
}
