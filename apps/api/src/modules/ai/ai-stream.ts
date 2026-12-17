import type { ServerResponse } from 'http'
import { Logger } from '@nestjs/common'
import type { GatewayStream } from './ai-gateway.service'

/** No byte from FastAPI for this long (three missed 15 s heartbeats): stop reading and end the response. */
export const SILENCE_WATCHDOG_MS = 45_000

const log = new Logger('AiStream')

export interface RelayOptions {
  requestId: string
  watchdogMs?: number
}

export type RelayEnd = 'upstream_ended' | 'client_closed' | 'silent' | 'upstream_error'

/**
 * Copies an upstream SSE body to the client, byte for byte, as it arrives.
 *
 * - Headers go out first and are flushed, so the client sees the 200 and the
 *   first events at once (nginx: `X-Accel-Buffering: no`).
 * - Each upstream chunk is written as it is read. The body is never collected,
 *   parsed or re-chunked, and there is no `compression` middleware in the app.
 * - Backpressure: when `res.write()` returns false the read from upstream
 *   waits for `drain`, so a slow client slows only its own read.
 * - Client closes the connection: our read of the upstream is aborted. This
 *   never cancels the run (only `POST /ai/runs/:runId/cancel` does).
 * - Upstream breaks or goes silent: the response is ended with no event of
 *   our own; the client resumes by cursor.
 *
 * Resolves when the response is finished, whatever the reason.
 */
export async function relayStream(upstream: GatewayStream, res: ServerResponse, opts: RelayOptions): Promise<RelayEnd> {
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.removeHeader('Content-Length')
  res.flushHeaders()
  res.socket?.setNoDelay(true)

  let end: RelayEnd = 'upstream_ended'
  let closed = false
  const onClose = () => {
    if (res.writableEnded) return
    closed = true
    end = 'client_closed'
    upstream.abort()
  }
  res.on('close', onClose)

  let timer: NodeJS.Timeout | undefined
  const arm = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      end = 'silent'
      upstream.abort()
    }, opts.watchdogMs ?? SILENCE_WATCHDOG_MS)
  }

  const reader = upstream.response.body!.getReader()
  arm()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      arm()
      if (closed || res.destroyed) break
      if (!res.write(value) && !closed) await drained(res)
    }
  } catch {
    // Aborted by us (client left, or silence) or broken by the upstream.
    if (end === 'upstream_ended') end = 'upstream_error'
  } finally {
    clearTimeout(timer)
    res.off('close', onClose)
    upstream.abort() // releases the upstream socket in every case
    reader.cancel().catch(() => undefined)
    if (!res.writableEnded && !res.destroyed) res.end()
  }
  log.log(`requestId=${opts.requestId} stream ${end}`)
  return end
}

/** Waits until the socket can take more, or the client is gone. */
function drained(res: ServerResponse): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      res.off('drain', done)
      res.off('close', done)
      resolve()
    }
    res.once('drain', done)
    res.once('close', done)
  })
}
