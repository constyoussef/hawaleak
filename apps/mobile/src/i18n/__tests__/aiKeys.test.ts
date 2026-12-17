import { ar } from '../ai'
import { withTraceLabels } from '@/lib/ai/traceLabels'
import { failureForReason, failureFromError } from '@/lib/ai/errors'
import type { AiStreamEvent } from '@/lib/ai/types'

const has = (path: string) => {
  const node = path
    .replace(/^ai\./, '')
    .split('.')
    .reduce<unknown>((n, p) => (typeof n === 'object' && n !== null ? (n as Record<string, unknown>)[p] : undefined), ar)
  return typeof node === 'string' || typeof (node as { other?: unknown } | undefined)?.other === 'string'
}

const event = (type: string, payload: object) =>
  ({ id: 'r:1', type, runId: 'r', conversationId: 'c', seq: 1, at: 't', payload }) as unknown as AiStreamEvent

/** Every key the backend or this client can put on screen must have words (spec: never a blank, never a raw key). */
describe('ai wire keys', () => {
  it('has words for every status, clarification, action and error key the service sends', () => {
    const keys = [
      'ai.status.understanding',
      'ai.status.retrievingContext',
      'ai.status.planning',
      'ai.status.searching',
      'ai.status.comparing',
      'ai.status.responding',
      'ai.clarify.whereAreYou',
      'ai.clarify.whichNeed',
      'ai.clarify.confirmArea',
      'ai.clarify.useMyLocation',
      'ai.clarify.pickArea',
      'ai.action.call',
      'ai.action.whatsapp',
      'ai.action.openPlace',
      'ai.action.directions',
      'ai.error.cancelled',
      'ai.error.tooSlow',
      'ai.error.tooComplex',
      'ai.error.limitReached',
      'ai.error.providerDown',
      'ai.error.searchDown',
      'ai.error.generic',
      'ai.error.interrupted',
    ]
    expect(keys.filter((k) => !has(k))).toEqual([])
  })

  it('has words for every notice key', () => {
    const notices = [
      'medicineUnknown',
      'availabilityUnknown',
      'partialResults',
      'radiusWidened',
      'hoursUnknown',
      'nothingFound',
      'resultsOutsideArea',
      'categoryNotAvailable',
      'locationApproximate',
    ]
    expect(notices.filter((n) => !has(`ai.notice.${n}`))).toEqual([])
  })

  it('has words for every error the client itself shows', () => {
    const reasons = [
      'cancelled', 'deadline_exceeded', 'tool_limit', 'iteration_limit', 'token_budget', 'cost_budget',
      'provider_unavailable', 'provider_error', 'tools_unavailable', 'tool_auth', 'persistence', 'internal_error',
      'interrupted', 'service_restart', 'service_shutdown',
    ]
    expect(reasons.map((r) => failureForReason(r).key).filter((k) => !has(k))).toEqual([])
    const codes = [
      'AI_AUDIENCE_NOT_ALLOWED', 'AI_CONVERSATION_NOT_FOUND', 'AI_RUN_NOT_FOUND', 'AI_RUN_ACTIVE',
      'AI_TOO_MANY_ACTIVE_RUNS', 'AI_RATE_LIMITED', 'AI_BUDGET_EXCEEDED', 'AI_LOCATION_INVALID', 'AI_UNAVAILABLE',
    ]
    const keys = [
      ...codes.map((code) => failureFromError({ status: 400, code, retryAfterS: null }).errorKey),
      failureFromError({ status: 0, code: null, retryAfterS: null }).errorKey,
      failureFromError({ status: 404, code: null, retryAfterS: null }).errorKey,
      'ai.error.signIn',
    ]
    expect(keys.filter((k) => !has(k))).toEqual([])
  })

  it('has words for every trace sentence derived from real step events', () => {
    const phases = ['understanding', 'retrieving_context', 'planning', 'executing_tools', 'evaluating', 'responding']
    const tools = ['places.search', 'places.nearby', 'places.details', 'categories.list', 'areas.resolve', 'something.new']
    const keys: string[] = []
    for (const phase of phases) {
      const out = withTraceLabels(event('agent.thinking', { phase, statusKey: 'ai.status.planning', iteration: 1 }))
      if (out.type === 'agent.thinking' && out.payload.labelKey) keys.push(out.payload.labelKey)
    }
    for (const tool of tools) {
      const s = withTraceLabels(event('tool.started', { toolExecutionId: 't', tool, statusKey: 'ai.status.searching' }))
      if (s.type === 'tool.started' && s.payload.labelKey) keys.push(s.payload.labelKey)
      for (const [ok, resultCount] of [[true, 3], [true, null], [false, null]] as const) {
        const c = withTraceLabels(
          event('tool.completed', { toolExecutionId: 't', tool, ok, durationMs: 1, resultCount, failureKind: null }),
        )
        if (c.type === 'tool.completed' && c.payload.summaryKey) keys.push(c.payload.summaryKey)
      }
    }
    expect(keys.length).toBeGreaterThan(10)
    expect(keys.filter((k) => !has(k))).toEqual([])
  })

  it('shows a visible trace row only for steps the user can follow (never the raw executing_tools phase)', () => {
    const out = withTraceLabels(event('agent.thinking', { phase: 'executing_tools', statusKey: 'x', iteration: 1 }))
    expect(out.type === 'agent.thinking' && out.payload.labelKey).toBeFalsy()
  })
})
