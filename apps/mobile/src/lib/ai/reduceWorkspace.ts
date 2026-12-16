import type {
  AiStreamEvent,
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
      })

    case 'agent.thinking':
      return { ...next, statusKey: event.payload.statusKey }

    case 'tool.started':
      return {
        ...next,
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

    case 'tool.completed': {
      const { toolExecutionId, tool, ok, failureKind } = event.payload
      const row = next.tools[toolExecutionId]
      return {
        ...next,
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
        status: 'completed',
        terminal: event.payload,
      })

    case 'run.failed':
      return withLayout({
        ...dropStreamingBuffers(next),
        status: event.payload.state,
        terminal: event.payload,
      })

    default:
      // An unknown type still advances lastSeq and changes nothing else.
      return next
  }
}
