import type {
  AiStreamEvent,
  TraceStep,
  UnknownPart,
  UserPart,
  WorkspaceLayoutMode,
  WorkspaceState,
} from './types'

/**
 * The one workspace reducer (streaming-protocol.md section 12): a pure
 * function of the events seen. Never mutates its input, never throws.
 */

export const STATUS_UNDERSTANDING = 'ai.status.understanding'

export const initialWorkspaceState: WorkspaceState = {
  conversationId: null,
  runId: null,
  status: 'idle',
  lastSeq: 0,
  statusKey: null,
  tools: {},
  parts: {},
  order: [],
  textBuffers: {},
  layoutHint: null,
  layout: 'conversation',
  terminal: null,
  needsResume: false,
  trace: [],
  traceStartedAt: null,
  traceDurationMs: null,
  searchRadiusKm: null,
}

type AnyPart = UserPart | UnknownPart

/** Order by (message in first-seen order, ordinal). */
function sortOrder(order: string[], parts: Record<string, AnyPart>): string[] {
  const messageRank = new Map<string, number>()
  for (const id of order) {
    const part = parts[id]
    if (part && !messageRank.has(part.messageId))
      messageRank.set(part.messageId, messageRank.size)
  }
  return [...order].sort((a, b) => {
    const pa = parts[a]
    const pb = parts[b]
    if (!pa || !pb) return 0
    const byMessage =
      (messageRank.get(pa.messageId) ?? 0) -
      (messageRank.get(pb.messageId) ?? 0)
    return byMessage !== 0 ? byMessage : pa.ordinal - pb.ordinal
  })
}

const has = (parts: ReadonlyArray<AnyPart>, type: string) =>
  parts.some((p) => p.type === type)

/**
 * Layout rules of expo-workspace-integration.md section 10, first match wins.
 * `parts` are the parts of the latest assistant message.
 */
export function deriveLayout(
  parts: ReadonlyArray<AnyPart>,
  layoutHint: WorkspaceLayoutMode | null,
): WorkspaceLayoutMode {
  const cards = parts.find(
    (p): p is Extract<UserPart, { type: 'place_cards' }> =>
      p.type === 'place_cards',
  )
  if (has(parts, 'clarification') && !cards) return 'conversation'
  if (has(parts, 'comparison')) return 'comparison'
  if (cards && cards.payload.items.length === 1) {
    const only = cards.payload.items[0]?.placeId
    const proposed = parts.some(
      (p) =>
        p.type === 'action_proposal' &&
        (
          p as Extract<UserPart, { type: 'action_proposal' }>
        ).payload.items.some((i) => i.placeId === only),
    )
    if (proposed) return 'detail'
  }
  if (has(parts, 'map') && cards)
    return layoutHint === 'results' ? 'results' : 'map'
  if (cards) return 'results'
  if (layoutHint && layoutHint !== 'conversation') {
    const needs: Record<WorkspaceLayoutMode, string | null> = {
      conversation: null,
      results: 'place_cards',
      map: 'map',
      comparison: 'comparison',
      detail: 'place_cards',
    }
    const need = needs[layoutHint]
    if (need && has(parts, need)) return layoutHint
  }
  return 'conversation'
}

/** Parts of the message that holds the last part in `order`. */
export function latestMessageParts(
  state: Pick<WorkspaceState, 'parts' | 'order'>,
): AnyPart[] {
  const lastId = state.order[state.order.length - 1]
  const last = lastId ? state.parts[lastId] : undefined
  if (!last) return []
  return state.order
    .map((id) => state.parts[id])
    .filter((p): p is AnyPart => !!p && p.messageId === last.messageId)
}

const withLayout = (state: WorkspaceState): WorkspaceState => ({
  ...state,
  layout: deriveLayout(latestMessageParts(state), state.layoutHint),
})

/** A step began: any thinking step still running is finished. */
const closeThinking = (trace: TraceStep[]): TraceStep[] =>
  trace.map((s) => (s.kind === 'thinking' && s.state === 'running' ? { ...s, state: 'done' } : s))

/**
 * Add a step to the trace. A step whose group is already a row does not make
 * a new row (a real run repeats planning, searching and comparing per round):
 * a tool row starts running again and keeps its other numbers; a phase row
 * that is already behind us stays as it was, and only the live last one
 * keeps running. So a run shows each distinct step once.
 */
function addStep(trace: TraceStep[], step: TraceStep): TraceStep[] {
  const closed = closeThinking(trace)
  const at = closed.findIndex((s) => s.kind === step.kind && s.groupKey !== undefined && s.groupKey === step.groupKey)
  if (at === -1) return [...closed, step]
  const prev = closed[at]!
  if (step.kind === 'thinking') {
    return at === closed.length - 1 ? closed.map((s, i) => (i === at ? { ...prev, state: 'running' } : s)) : closed
  }
  return closed.map((s, i) =>
    i === at
      ? {
          ...prev,
          labelKey: step.labelKey,
          params: step.params,
          state: 'running',
          durationMs: null,
          execIds: [...(prev.execIds ?? [prev.id]), step.id],
        }
      : s,
  )
}

const radiusOf = (params: Record<string, string | number> | undefined, current: number | null) =>
  typeof params?.radiusKm === 'number' ? params.radiusKm : current

/** The run ended: running steps finish (done after a normal end, failed after a stop or error). */
function endTrace(trace: TraceStep[], ok: boolean, startedAt: string | null, at: string) {
  const start = startedAt ? Date.parse(startedAt) : NaN
  const end = Date.parse(at)
  return {
    trace: trace.map((s): TraceStep => (s.state === 'running' ? { ...s, state: ok ? 'done' : 'failed' } : s)),
    traceDurationMs: Number.isNaN(start) || Number.isNaN(end) ? null : Math.max(0, end - start),
  }
}

function dropStreamingBuffers(state: WorkspaceState): WorkspaceState {
  return { ...state, tools: {}, statusKey: null, textBuffers: {} }
}

export function reduceWorkspace(
  state: WorkspaceState,
  event: AiStreamEvent,
): WorkspaceState {
  if (event.type === 'heartbeat') return state

  // A new run restarts the per-run sequence; later events of a stale run are dropped.
  let base = state
  if (event.type === 'run.started') {
    base = { ...state, lastSeq: 0, needsResume: false }
  } else if (state.runId !== null && event.runId !== state.runId) {
    return state
  }

  if (event.seq <= base.lastSeq) return state
  if (event.seq > base.lastSeq + 1) return { ...state, needsResume: true }

  const next: WorkspaceState = { ...base, lastSeq: event.seq }

  switch (event.type) {
    case 'run.started':
      return withLayout({
        ...next,
        conversationId: event.conversationId,
        runId: event.runId,
        status: 'streaming',
        statusKey: STATUS_UNDERSTANDING,
        tools: {},
        textBuffers: {},
        layoutHint: null,
        terminal: null,
        trace: [],
        traceStartedAt: event.at,
        traceDurationMs: null,
        searchRadiusKm: null,
      })

    case 'agent.thinking': {
      const { labelKey, params, phase, statusKey } = event.payload
      if (!labelKey) return { ...next, statusKey }
      const step: TraceStep = {
        id: `think-${event.seq}`,
        kind: 'thinking',
        phase,
        tool: null,
        labelKey,
        params: params ?? {},
        state: 'running',
        durationMs: null,
        groupKey: `${labelKey}|${JSON.stringify(params ?? {})}`,
      }
      return {
        ...next,
        statusKey,
        trace: addStep(next.trace, step),
        searchRadiusKm: radiusOf(params, next.searchRadiusKm),
      }
    }

    case 'tool.started': {
      const step: TraceStep = {
        id: event.payload.toolExecutionId,
        kind: 'tool',
        phase: 'executing_tools',
        tool: event.payload.tool,
        labelKey: event.payload.labelKey ?? event.payload.statusKey,
        params: event.payload.params ?? {},
        state: 'running',
        durationMs: null,
        groupKey: `${event.payload.labelKey ?? event.payload.statusKey}|${JSON.stringify(event.payload.params ?? {})}`,
      }
      return {
        ...next,
        trace: addStep(next.trace, step),
        searchRadiusKm: radiusOf(event.payload.params, next.searchRadiusKm),
        tools: {
          ...next.tools,
          [event.payload.toolExecutionId]: {
            toolExecutionId: event.payload.toolExecutionId,
            tool: event.payload.tool,
            statusKey: event.payload.statusKey,
            state: 'running',
            failureKind: null,
          },
        },
      }
    }

    case 'tool.completed': {
      const { toolExecutionId, tool, ok, failureKind, summaryKey, params, durationMs } = event.payload
      const row = next.tools[toolExecutionId]
      const isRow = (t: TraceStep) => t.id === toolExecutionId || (t.execIds?.includes(toolExecutionId) ?? false)
      const known = next.trace.some(isRow)
      // A row that ran in several rounds shows its highest count, not the last round's.
      const finished = (t: TraceStep): TraceStep => {
        const count = typeof params?.count === 'number' ? params.count : null
        const peak = count === null ? t.peak : Math.max(t.peak ?? 0, count)
        return {
          ...t,
          state: ok ? 'done' : 'failed',
          durationMs,
          labelKey: summaryKey ?? t.labelKey,
          params: params && count !== null && peak !== undefined ? { ...params, count: peak } : (params ?? t.params),
          ...(peak !== undefined ? { peak } : {}),
        }
      }
      const trace = known
        ? next.trace.map((t) => (isRow(t) ? finished(t) : t))
        : [
            ...next.trace,
            finished({
              id: toolExecutionId,
              kind: 'tool',
              phase: 'executing_tools',
              tool,
              labelKey: '',
              params: {},
              state: 'running',
              durationMs: null,
            }),
          ].filter((t) => t.labelKey !== '')
      return {
        ...next,
        trace,
        searchRadiusKm: radiusOf(params, next.searchRadiusKm),
        tools: {
          ...next.tools,
          [toolExecutionId]: {
            toolExecutionId,
            tool,
            statusKey: row?.statusKey ?? '',
            state: ok ? 'done' : 'failed',
            failureKind,
          },
        },
      }
    }

    case 'message.delta': {
      const { partId, ordinal, textDelta } = event.payload
      const buffer = next.textBuffers[partId] ?? { next: 0, text: '' }
      if (ordinal < buffer.next) return next
      if (ordinal > buffer.next) return { ...next, needsResume: true }
      return {
        ...next,
        textBuffers: {
          ...next.textBuffers,
          [partId]: { next: buffer.next + 1, text: buffer.text + textDelta },
        },
      }
    }

    case 'workspace.updated': {
      const payload = event.payload
      if (payload.op === 'upsert_part') {
        const { part } = payload
        const { [part.partId]: _gone, ...buffers } = next.textBuffers
        const parts = { ...next.parts, [part.partId]: part }
        const order = next.order.includes(part.partId)
          ? next.order
          : [...next.order, part.partId]
        return withLayout({
          ...next,
          parts,
          textBuffers: buffers,
          order: sortOrder(order, parts),
        })
      }
      if (payload.op === 'remove_part') {
        const { [payload.partId]: _removed, ...parts } = next.parts
        return withLayout({
          ...next,
          parts,
          order: next.order.filter((id) => id !== payload.partId),
        })
      }
      return withLayout({ ...next, layoutHint: payload.layout })
    }

    case 'run.completed':
      return withLayout({
        ...dropStreamingBuffers(next),
        ...endTrace(next.trace, true, next.traceStartedAt, event.at),
        status: 'completed',
        terminal: event.payload,
      })

    case 'run.failed':
      return withLayout({
        ...dropStreamingBuffers(next),
        ...endTrace(next.trace, false, next.traceStartedAt, event.at),
        status: event.payload.state,
        terminal: event.payload,
      })

    default:
      // An unknown type still advances lastSeq and changes nothing else.
      return next
  }
}
