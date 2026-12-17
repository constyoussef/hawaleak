import {
  deriveLayout,
  initialWorkspaceState,
  reduceWorkspace,
} from '../reduceWorkspace'
import type { AiStreamEvent, UserPart, WorkspaceState } from '../types'

const RUN = 'run-x'
let seq = 0
const base = () => ({
  id: `${RUN}:${++seq}` as const,
  runId: RUN,
  conversationId: 'c1',
  seq,
  at: '2026-12-16T10:00:00.000Z',
})
/** An event with the next gapless seq (or an explicit one). */
function ev<T extends AiStreamEvent['type']>(
  type: T,
  payload: Extract<AiStreamEvent, { type: T }>['payload'],
  at?: number,
): AiStreamEvent {
  const b = base()
  return { ...b, seq: at ?? b.seq, type, payload } as AiStreamEvent
}

const started = () =>
  ev('run.started', {
    userMessageId: 'u1',
    assistantMessageId: 'm1',
    state: 'running',
    startedAt: '2026-12-16T10:00:00.000Z',
    deadlineAt: '2026-12-16T10:01:00.000Z',
    locale: 'ar',
  })

const part = (
  type: UserPart['type'] | 'comparison',
  ordinal: number,
  payload: object,
  messageId = 'm1',
): UserPart =>
  ({
    partId: `p-${type}-${ordinal}`,
    messageId,
    ordinal,
    type,
    schemaVersion: 1,
    payload,
    createdAt: '',
  }) as UserPart

const upsert = (p: UserPart) =>
  ev('workspace.updated', { op: 'upsert_part', part: p })

const card = (placeId: string) => ({
  placeId,
  name: placeId,
  nameAr: null,
  categorySlug: 'pharmacy',
  lat: 0,
  lng: 0,
  distanceKm: 1,
  distanceKind: 'straight_line' as const,
  openNow: true,
  closesAt: null,
  opensAt: null,
  matchReason: 'category' as const,
  availability: 'unknown' as const,
  availabilityCheckedAt: null,
  confidence: 'high' as const,
  phone: null,
  whatsapp: null,
  matchedOffering: null,
})

const fold = (
  events: AiStreamEvent[],
  from: WorkspaceState = initialWorkspaceState,
) => events.reduce(reduceWorkspace, from)

beforeEach(() => {
  seq = 0
})

describe('reduceWorkspace', () => {
  it('starts a run and shows the understanding status', () => {
    const s = fold([started()])
    expect(s.status).toBe('streaming')
    expect(s.runId).toBe(RUN)
    expect(s.lastSeq).toBe(1)
    expect(s.statusKey).toBe('ai.status.understanding')
  })

  it('drops a duplicate or older seq and returns the same state', () => {
    const s1 = fold([
      started(),
      ev('agent.thinking', {
        phase: 'planning',
        statusKey: 'ai.status.planning',
        iteration: 0,
      }),
    ])
    const dup = ev(
      'agent.thinking',
      { phase: 'evaluating', statusKey: 'ai.status.comparing', iteration: 0 },
      2,
    )
    expect(reduceWorkspace(s1, dup)).toBe(s1)
    expect(s1.statusKey).toBe('ai.status.planning')
  })

  it('does not apply a gap in seq and asks to resume', () => {
    const s1 = fold([started()])
    const gap = ev(
      'agent.thinking',
      { phase: 'planning', statusKey: 'ai.status.planning', iteration: 0 },
      5,
    )
    const s2 = reduceWorkspace(s1, gap)
    expect(s2.needsResume).toBe(true)
    expect(s2.lastSeq).toBe(1)
    expect(s2.statusKey).toBe('ai.status.understanding')
  })

  it('ignores a heartbeat', () => {
    const s1 = fold([started()])
    const hb = {
      ...base(),
      seq: 0,
      type: 'heartbeat',
      payload: {},
    } as AiStreamEvent
    expect(reduceWorkspace(s1, hb)).toBe(s1)
  })

  it('tracks tool rows, and adds an unknown completed tool as finished', () => {
    const s = fold([
      started(),
      ev('tool.started', {
        toolExecutionId: 't1',
        tool: 'places.search',
        statusKey: 'ai.status.searching',
        iteration: 1,
      }),
      ev('tool.completed', {
        toolExecutionId: 't1',
        tool: 'places.search',
        ok: true,
        durationMs: 5,
        resultCount: 2,
        failureKind: null,
      }),
      ev('tool.completed', {
        toolExecutionId: 't9',
        tool: 'places.nearby',
        ok: false,
        durationMs: 5,
        resultCount: null,
        failureKind: 'timeout',
      }),
    ])
    expect(s.tools.t1?.state).toBe('done')
    expect(s.tools.t9?.state).toBe('failed')
  })

  it('upserts a part by partId (replaces, never duplicates) and orders by ordinal', () => {
    const second = part('notice', 1, {
      noticeKey: 'nothingFound',
      level: 'info',
    })
    const first = part('text', 0, { text: 'a' })
    const s = fold([
      started(),
      upsert(second),
      upsert(first),
      upsert(part('text', 0, { text: 'b' })),
    ])
    expect(s.order).toEqual(['p-text-0', 'p-notice-1'])
    expect(
      (s.parts['p-text-0'] as { payload: { text: string } }).payload.text,
    ).toBe('b')
  })

  it('removes a part and ignores an unknown id', () => {
    const s = fold([
      started(),
      upsert(part('text', 0, { text: 'a' })),
      ev('workspace.updated', { op: 'remove_part', partId: 'nope' }),
      ev('workspace.updated', { op: 'remove_part', partId: 'p-text-0' }),
    ])
    expect(s.order).toEqual([])
    expect(s.parts).toEqual({})
  })

  it('accumulates deltas in order and replaces the buffer with the final part', () => {
    const delta = (ordinal: number, textDelta: string) =>
      ev('message.delta', {
        messageId: 'm1',
        partId: 'p-text-0',
        ordinal,
        textDelta,
      })
    const mid = fold([started(), delta(0, 'اهلا '), delta(1, 'بيك')])
    expect(mid.textBuffers['p-text-0']).toEqual({ next: 2, text: 'اهلا بيك' })
    const done = fold([upsert(part('text', 0, { text: 'اهلا بيك' }))], mid)
    expect(done.textBuffers).toEqual({})
  })

  it('ignores a repeated delta ordinal and resumes on a skipped one', () => {
    const delta = (ordinal: number) =>
      ev('message.delta', {
        messageId: 'm1',
        partId: 'p',
        ordinal,
        textDelta: 'x',
      })
    const s1 = fold([started(), delta(0)])
    // Same ordinal again under a fresh seq: lower than next, ignored.
    const s2 = reduceWorkspace(s1, delta(0))
    expect(s2.textBuffers.p?.text).toBe('x')
    const s3 = reduceWorkspace(s2, delta(5))
    expect(s3.needsResume).toBe(true)
    expect(s3.textBuffers.p?.text).toBe('x')
  })

  it('completes: clears the status line, tools and unfinished buffers, keeps parts', () => {
    const s = fold([
      started(),
      ev('tool.started', {
        toolExecutionId: 't1',
        tool: 'places.search',
        statusKey: 'ai.status.searching',
        iteration: 1,
      }),
      ev('message.delta', {
        messageId: 'm1',
        partId: 'p',
        ordinal: 0,
        textDelta: 'x',
      }),
      upsert(part('text', 0, { text: 'kept' })),
      ev('run.completed', {
        state: 'completed',
        assistantMessageId: 'm1',
        outcome: 'answered',
        toolCalls: 1,
        durationMs: 1,
        completedAt: '',
      }),
    ])
    expect(s.status).toBe('completed')
    expect(s.statusKey).toBeNull()
    expect(s.tools).toEqual({})
    expect(s.textBuffers).toEqual({})
    expect(s.order).toEqual(['p-text-0'])
    expect(s.terminal?.state).toBe('completed')
  })

  it('run.failed with state cancelled keeps committed parts and drops live text', () => {
    const s = fold([
      started(),
      ev('message.delta', {
        messageId: 'm1',
        partId: 'p',
        ordinal: 0,
        textDelta: 'half',
      }),
      upsert(
        part('notice', 0, {
          noticeKey: 'radiusWidened',
          level: 'info',
          params: { radiusKm: 3 },
        }),
      ),
      ev('run.failed', {
        state: 'cancelled',
        reason: 'cancelled',
        errorKey: 'ai.error.cancelled',
        retryable: false,
        hasPartialParts: true,
        failedAt: '',
      }),
    ])
    expect(s.status).toBe('cancelled')
    expect(s.textBuffers).toEqual({})
    expect(s.order).toEqual(['p-notice-0'])
  })

  it('accepts a second run (seq restarts at 1) and keeps the earlier message parts in order', () => {
    const first = fold([started(), upsert(part('text', 0, { text: 'one' }))])
    seq = 0
    const secondRun = [
      { ...started(), runId: 'run-y', id: 'run-y:1' as const },
      {
        ...upsert({
          ...part('text', 0, { text: 'two' }, 'm2'),
          partId: 'p-two',
        }),
        runId: 'run-y',
        seq: 2,
        id: 'run-y:2' as const,
      },
    ] as AiStreamEvent[]
    const s = fold(secondRun, first)
    expect(s.runId).toBe('run-y')
    expect(s.order.map((id) => s.parts[id]?.messageId)).toEqual(['m1', 'm2'])
  })

  it('ignores an event of a stale run', () => {
    const s1 = fold([started()])
    const stale = {
      ...ev('agent.thinking', {
        phase: 'planning',
        statusKey: 'ai.status.planning',
        iteration: 0,
      }),
      runId: 'old',
    } as AiStreamEvent
    expect(reduceWorkspace(s1, stale)).toBe(s1)
  })

  it('advances lastSeq on an unknown event type and changes nothing else', () => {
    const s1 = fold([started()])
    const odd = {
      ...base(),
      type: 'approval.required',
      payload: {},
    } as unknown as AiStreamEvent
    const s2 = reduceWorkspace(s1, odd)
    expect(s2.lastSeq).toBe(2)
    expect(s2.statusKey).toBe(s1.statusKey)
  })
})

describe('deriveLayout', () => {
  const text = part('text', 0, { text: 'hi' })
  const two = part('place_cards', 1, {
    items: [card('a'), card('b')],
    searchedRadiusKm: 1,
  })
  const one = part('place_cards', 1, {
    items: [card('a')],
    searchedRadiusKm: 1,
  })
  const map = part('map', 2, {
    pins: [{ placeId: 'a', lat: 0, lng: 0, rank: 1 }],
    bounds: null,
    showUserLocation: true,
  })
  const actionForA = part('action_proposal', 3, {
    items: [{ action: 'call', placeId: 'a', labelKey: 'ai.action.call' }],
  })
  const clarify = part('clarification', 1, {
    askFor: 'item',
    options: [],
    allowFreeText: true,
  })
  const comparison = part('comparison', 4, { placeIds: ['a', 'b'], rows: [] })

  it('1: clarification without cards is conversation', () => {
    expect(deriveLayout([text, clarify], 'results')).toBe('conversation')
  })
  it('2: comparison wins over cards', () => {
    expect(deriveLayout([two, comparison], null)).toBe('comparison')
  })
  it('3: one card with an action for it is detail', () => {
    expect(deriveLayout([one, actionForA], null)).toBe('detail')
    expect(deriveLayout([one], null)).toBe('results')
  })
  it('4 and 5: map with cards is map, unless the hint says results', () => {
    expect(deriveLayout([two, map], null)).toBe('map')
    expect(deriveLayout([two, map], 'results')).toBe('results')
  })
  it('6: cards alone are results', () => {
    expect(deriveLayout([text, two], null)).toBe('results')
  })
  it('7: a hint never forces a mode without its parts', () => {
    expect(deriveLayout([text], 'map')).toBe('conversation')
    expect(deriveLayout([text], 'comparison')).toBe('conversation')
  })
  it('8: otherwise conversation', () => {
    expect(deriveLayout([text], null)).toBe('conversation')
    expect(deriveLayout([], null)).toBe('conversation')
  })

  it('the reducer derives the layout from the latest message after each event', () => {
    const s = fold([started(), upsert(text), upsert(two)])
    expect(s.layout).toBe('results')
  })
})

describe('trace', () => {
  const think = (labelKey?: string, params?: Record<string, string | number>) =>
    ev('agent.thinking', {
      phase: 'understanding',
      statusKey: 'ai.status.understanding',
      iteration: 0,
      ...(labelKey ? { labelKey, params } : {}),
    })
  const toolStart = (id: string, radiusKm: number) =>
    ev('tool.started', {
      toolExecutionId: id,
      tool: 'places.search',
      statusKey: 'ai.status.searching',
      iteration: 1,
      labelKey: 'ai.trace.searchStationery',
      params: { radiusKm },
    })
  const toolDone = (
    id: string,
    summaryKey: string,
    params: Record<string, string | number>,
  ) =>
    ev('tool.completed', {
      toolExecutionId: id,
      tool: 'places.search',
      ok: true,
      durationMs: 800,
      resultCount: 3,
      failureKind: null,
      summaryKey,
      params,
    })

  it('adds a row only for a thinking event with a label, and closes the earlier thinking row', () => {
    const s = fold([
      started(),
      think(),
      think('ai.trace.understood', { need: 'x' }),
      think('ai.trace.locating'),
    ])
    expect(s.trace.map((t) => [t.labelKey, t.state])).toEqual([
      ['ai.trace.understood', 'done'],
      ['ai.trace.locating', 'running'],
    ])
  })

  it('a tool row runs, then takes the sentence of its completion; the radius follows the steps', () => {
    const s1 = fold([started(), toolStart('t1', 1)])
    expect(s1.trace[0]).toMatchObject({
      state: 'running',
      params: { radiusKm: 1 },
    })
    expect(s1.searchRadiusKm).toBe(1)
    const s2 = fold([toolDone('t1', 'ai.trace.foundFew', { radiusKm: 3 })], s1)
    expect(s2.trace[0]).toMatchObject({
      state: 'done',
      labelKey: 'ai.trace.foundFew',
      durationMs: 800,
    })
    expect(s2.searchRadiusKm).toBe(3)
  })

  it('completing ends running rows and measures the run from the event times', () => {
    const s = fold([
      started(),
      think('ai.trace.locating'),
      {
        ...ev('run.completed', {
          state: 'completed',
          assistantMessageId: 'm1',
          outcome: 'answered',
          toolCalls: 0,
          durationMs: 0,
          completedAt: '',
        }),
        at: '2026-12-16T10:00:02.100Z',
      } as AiStreamEvent,
    ])
    expect(s.trace.every((t) => t.state === 'done')).toBe(true)
    expect(s.traceDurationMs).toBe(2100)
  })

  it('a stopped run marks running rows failed and keeps the trace', () => {
    const s = fold([
      started(),
      toolStart('t1', 1),
      ev('run.failed', {
        state: 'cancelled',
        reason: 'cancelled',
        errorKey: 'ai.error.cancelled',
        retryable: false,
        hasPartialParts: false,
        failedAt: '',
      }),
    ])
    expect(s.trace.map((t) => t.state)).toEqual(['failed'])
  })

  it('a new run starts a fresh trace', () => {
    const first = fold([started(), think('ai.trace.locating')])
    seq = 0
    const s = reduceWorkspace(first, {
      ...started(),
      runId: 'run-z',
      id: 'run-z:1' as const,
    } as AiStreamEvent)
    expect(s.trace).toEqual([])
    expect(s.searchRadiusKm).toBeNull()
  })
})
