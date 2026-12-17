import { createStreamClient, type StreamFetch, type StreamResponse } from '../streamClient'
import type { AiStreamEvent, StreamEnd } from '../types'

const RUN = '0192f3c4-7a10-7b2e-9c11-5d0e8a4b6f01'
const CONV = 'conv-1'
const at = '2026-12-17T10:00:00.000Z'

const env = (seq: number, type: string, payload: object) => ({
  id: `${RUN}:${seq}`,
  type,
  runId: RUN,
  conversationId: CONV,
  seq,
  at,
  payload,
})
const frame = (e: ReturnType<typeof env>) => `id: ${e.id}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`
const heartbeat = `event: heartbeat\ndata: ${JSON.stringify({ ...env(0, 'heartbeat', {}), id: `${RUN}:0` })}\n\n`

const started = env(1, 'run.started', {
  userMessageId: 'u',
  assistantMessageId: 'a',
  state: 'running',
  startedAt: at,
  deadlineAt: '2099-01-01T00:00:00.000Z',
  locale: 'ar',
})
const part = (seq: number, partId: string) =>
  env(seq, 'workspace.updated', {
    op: 'upsert_part',
    part: { partId, messageId: 'a', ordinal: seq, type: 'text', schemaVersion: 1, payload: { text: partId }, createdAt: at },
  })
const completed = (seq: number) =>
  env(seq, 'run.completed', { state: 'completed', assistantMessageId: 'a', outcome: 'answered', toolCalls: 0, durationMs: 1, completedAt: at })

const enc = new TextEncoder()

interface Script {
  /** HTTP status; default 200. */
  status?: number
  body?: object
  chunks?: string[]
  /** After the chunks, never answer (until aborted). */
  hang?: boolean
  /** Reject the fetch itself (network down). */
  networkError?: boolean
}

function makeFetch(scripts: Script[]) {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = []
  const fetch: StreamFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body })
    const s = scripts[calls.length - 1] ?? { chunks: [] }
    if (s.networkError) throw new Error('network')
    const status = s.status ?? 200
    const ok = status >= 200 && status < 300
    const queue = [...(s.chunks ?? [])]
    const res: StreamResponse = {
      ok,
      status,
      headers: { get: (n) => (n.toLowerCase() === 'content-type' ? (ok ? 'text/event-stream; charset=utf-8' : 'application/json') : null) },
      text: async () => JSON.stringify(s.body ?? {}),
      body: ok
        ? {
            getReader: () => ({
              read: () =>
                new Promise((resolve, reject) => {
                  const next = queue.shift()
                  if (next !== undefined) return resolve({ done: false, value: enc.encode(next) })
                  if (!s.hang) return resolve({ done: true })
                  init.signal.addEventListener('abort', () => reject(new Error('aborted')))
                }),
              cancel: async () => undefined,
            }),
          }
        : null,
    }
    return res
  }
  return { fetch, calls }
}

function setup(scripts: Script[], over: Partial<Parameters<typeof createStreamClient>[0]> = {}) {
  const { fetch, calls } = makeFetch(scripts)
  const getToken = jest.fn(async (_o?: { forceRefresh?: boolean }) => 'tok')
  const client = createStreamClient({
    fetch,
    baseUrl: () => 'https://api.test',
    getToken,
    headers: () => ({ 'X-App-Version': '1.0.0+13' }),
    appVersion: () => '1.0.0+13',
    sleep: async () => undefined,
    random: () => 0.5,
    ...over,
  })
  const events: AiStreamEvent[] = []
  const ends: StreamEnd[] = []
  const connections: string[] = []
  const handlers = {
    onEvent: (e: AiStreamEvent) => events.push(e),
    onEnd: (_e: StreamEnd) => undefined,
    onConnection: (s: string, n: number) => connections.push(`${s}:${n}`),
  }
  const done = new Promise<StreamEnd>((resolve) => {
    handlers.onEnd = (e) => {
      ends.push(e)
      resolve(e)
    }
  })
  return { client, calls, events, ends, connections, handlers, done, getToken }
}

const OPEN = {
  conversationId: CONV,
  text: 'صيدلية',
  idempotencyKey: 'key-1',
  location: { mode: 'area' as const, areaSlug: 'faqous' },
  locale: 'ar' as const,
}

describe('stream client: open', () => {
  it('posts the message with the contract headers and body, and stops on the terminal event', async () => {
    const t = setup([{ chunks: [frame(started), heartbeat, frame(part(2, 'p1')), frame(completed(3))] }])
    t.client.open(OPEN, t.handlers)
    const end = await t.done
    expect(end.kind).toBe('terminal')
    expect(t.events.map((e) => e.type)).toEqual(['run.started', 'workspace.updated', 'run.completed'])
    const call = t.calls[0]!
    expect(call.url).toBe(`https://api.test/ai/conversations/${CONV}/messages`)
    expect(call.method).toBe('POST')
    expect(call.headers).toMatchObject({
      Authorization: 'Bearer tok',
      'Idempotency-Key': 'key-1',
      Accept: 'text/event-stream',
      'Accept-Language': 'ar',
      'X-App-Version': '1.0.0+13',
    })
    expect(JSON.parse(call.body!)).toEqual({
      text: 'صيدلية',
      location: { mode: 'area', areaSlug: 'faqous' },
      clientContext: { locale: 'ar', appVersion: '1.0.0+13' },
    })
    expect(t.calls).toHaveLength(1)
  })

  it('reads frames split across chunks and ignores heartbeats for state', async () => {
    const all = frame(started) + heartbeat + frame(part(2, 'p1')) + frame(completed(3))
    const chunks = all.match(/[\s\S]{1,17}/g)!
    const t = setup([{ chunks }])
    t.client.open(OPEN, t.handlers)
    await t.done
    expect(t.events.filter((e) => e.type === 'heartbeat')).toHaveLength(0)
    expect(t.events.map((e) => e.seq)).toEqual([1, 2, 3])
  })

  it('adds trace wording to step events only', async () => {
    const tool = env(2, 'tool.started', { toolExecutionId: 't1', tool: 'places.search', statusKey: 'ai.status.searching' })
    const done = env(3, 'tool.completed', { toolExecutionId: 't1', tool: 'places.search', ok: true, durationMs: 5, resultCount: 4, failureKind: null })
    const t = setup([{ chunks: [frame(started), frame(tool), frame(done), frame(completed(4))] }])
    t.client.open(OPEN, t.handlers)
    await t.done
    const started2 = t.events[1] as Extract<AiStreamEvent, { type: 'tool.started' }>
    const finished = t.events[2] as Extract<AiStreamEvent, { type: 'tool.completed' }>
    expect(started2.payload.labelKey).toBe('ai.trace.tool.placesSearch')
    expect(finished.payload.summaryKey).toBe('ai.trace.done.found')
    expect(finished.payload.params).toEqual({ count: 4 })
  })

  it('ends with an error (no retry) on a 409 and keeps the code', async () => {
    const t = setup([{ status: 409, body: { code: 'AI_RUN_ACTIVE' } }])
    t.client.open(OPEN, t.handlers)
    const end = await t.done
    expect(end).toEqual({ kind: 'error', error: { status: 409, code: 'AI_RUN_ACTIVE', retryAfterS: null } })
    expect(t.calls).toHaveLength(1)
  })

  it('refreshes the token once on a 401 and retries the same request', async () => {
    const t = setup([{ status: 401 }, { chunks: [frame(started), frame(completed(2))] }])
    t.client.open(OPEN, t.handlers)
    expect((await t.done).kind).toBe('terminal')
    expect(t.getToken).toHaveBeenCalledWith({ forceRefresh: true })
    expect(t.calls[1]!.headers['Idempotency-Key']).toBe('key-1')
  })
})

describe('stream client: reconnect', () => {
  it('resumes with Last-Event-ID after the stream closes without a terminal event, and never repeats a seq', async () => {
    const t = setup([
      { chunks: [frame(started), frame(part(2, 'p1')), frame(part(3, 'p2'))] }, // closes early
      // the server replays after the cursor, but a stale proxy repeats seq 3: dropped
      { chunks: [frame(part(3, 'p2')), frame(part(4, 'p3')), frame(completed(5))] },
    ])
    t.client.open(OPEN, t.handlers)
    const end = await t.done
    expect(end.kind).toBe('terminal')
    expect(t.events.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5])
    expect(t.calls[1]).toMatchObject({ method: 'GET', url: `https://api.test/ai/runs/${RUN}/events` })
    expect(t.calls[1]!.headers['Last-Event-ID']).toBe(`${RUN}:3`)
    expect(t.calls[1]!.headers['Idempotency-Key']).toBeUndefined()
    expect(t.connections).toContain('reconnecting:1')
  })

  it('re-posts with the same Idempotency-Key when nothing arrived before the break', async () => {
    const t = setup([{ networkError: true }, { chunks: [frame(started), frame(completed(2))] }])
    t.client.open(OPEN, t.handlers)
    expect((await t.done).kind).toBe('terminal')
    expect(t.calls[1]).toMatchObject({ method: 'POST' })
    expect(t.calls[1]!.headers['Idempotency-Key']).toBe('key-1')
  })

  it('treats a gap in seq as a broken stream: re-attaches from the last applied seq', async () => {
    const t = setup([
      { chunks: [frame(started), frame(part(3, 'skipped'))] }, // seq 2 never came
      { chunks: [frame(part(2, 'p1')), frame(part(3, 'p2')), frame(completed(4))] },
    ])
    t.client.open(OPEN, t.handlers)
    await t.done
    expect(t.events.map((e) => e.seq)).toEqual([1, 2, 3, 4])
    expect(t.calls[1]!.headers['Last-Event-ID']).toBe(`${RUN}:1`)
  })

  it('counts any bytes as liveness but reconnects after 45 s of silence', async () => {
    jest.useFakeTimers()
    try {
      const t = setup(
        [{ chunks: [frame(started)], hang: true }, { chunks: [frame(completed(2))] }],
        { idleMs: 45_000 },
      )
      t.client.open(OPEN, t.handlers)
      await jest.advanceTimersByTimeAsync(44_000)
      expect(t.calls).toHaveLength(1)
      await jest.advanceTimersByTimeAsync(1_500)
      const end = await t.done
      expect(end.kind).toBe('terminal')
      expect(t.calls[1]!.headers['Last-Event-ID']).toBe(`${RUN}:1`)
    } finally {
      jest.useRealTimers()
    }
  })

  it('gives up with `lost` after the attempts are used, and `error` when no run was ever seen', async () => {
    const lost = setup([{ chunks: [frame(started)] }, ...Array.from({ length: 8 }, () => ({ networkError: true }))], { maxAttempts: 3 })
    lost.client.open(OPEN, lost.handlers)
    expect((await lost.done).kind).toBe('lost')
    expect(lost.calls).toHaveLength(1 + 3) // the first connection, then 3 reconnect attempts

    const never = setup(Array.from({ length: 8 }, () => ({ networkError: true })), { maxAttempts: 2 })
    never.client.open(OPEN, never.handlers)
    expect(await never.done).toEqual({ kind: 'error', error: { status: 0, code: null, retryAfterS: null } })
  })

  it('answers 410 with cursor_expired and does not retry', async () => {
    const t = setup([{ status: 410, body: { code: 'AI_CURSOR_EXPIRED' } }])
    t.client.resume({ runId: RUN, afterSeq: 7 }, t.handlers)
    expect((await t.done).kind).toBe('cursor_expired')
    expect(t.calls).toHaveLength(1)
    expect(t.calls[0]!.headers['Last-Event-ID']).toBe(`${RUN}:7`)
  })

  it('resume without a cursor sends no Last-Event-ID and replays from the start', async () => {
    const t = setup([{ chunks: [frame(started), frame(part(2, 'p1')), frame(completed(3))] }])
    t.client.resume({ runId: RUN, afterSeq: null }, t.handlers)
    await t.done
    expect(t.calls[0]!.headers['Last-Event-ID']).toBeUndefined()
    expect(t.events).toHaveLength(3)
  })

  it('close() stops reading without a terminal end and sends no further request', async () => {
    const t = setup([{ chunks: [frame(started)], hang: true }])
    const handle = t.client.open(OPEN, t.handlers)
    await new Promise((r) => setTimeout(r, 10))
    handle.close()
    expect((await t.done).kind).toBe('aborted')
    expect(t.calls).toHaveLength(1)
  })
})
