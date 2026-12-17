import type { SseFrame } from './sseParser'
import type { AiEventType, AiStreamEvent } from './types'

const KNOWN: ReadonlySet<string> = new Set<AiEventType>([
  'run.started',
  'agent.thinking',
  'tool.started',
  'tool.completed',
  'message.delta',
  'workspace.updated',
  'approval.required',
  'run.completed',
  'run.failed',
  'heartbeat',
])

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * unknown -> a stream event, or null when the envelope is not one. A valid
 * envelope with a `type` this build does not know is kept (the reducer
 * advances past it and changes nothing).
 */
export function decodeEvent(raw: unknown): AiStreamEvent | null {
  if (!isRecord(raw)) return null
  const { id, type, runId, conversationId, seq, at, payload } = raw
  if (
    typeof id !== 'string' ||
    typeof type !== 'string' ||
    typeof runId !== 'string' ||
    typeof conversationId !== 'string' ||
    typeof seq !== 'number' ||
    !Number.isInteger(seq) ||
    seq < 0 ||
    typeof at !== 'string' ||
    !isRecord(payload)
  )
    return null
  return raw as unknown as AiStreamEvent
}

/**
 * One SSE frame -> an event. `null` for a frame that is not an event (bad
 * JSON, wrong envelope). The envelope's own `type` wins over the `event:` line.
 */
export function decodeFrame(frame: SseFrame): AiStreamEvent | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(frame.data)
  } catch {
    return null
  }
  return decodeEvent(parsed)
}

export const isKnownEventType = (type: string): type is AiEventType =>
  KNOWN.has(type)
