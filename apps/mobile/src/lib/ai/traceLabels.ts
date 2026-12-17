import type { AgentPhase, AiStreamEvent } from './types'

/**
 * The backend sends only safe fields on step events (phase, tool name, ok,
 * result count, duration). The words of the agent trace come from here:
 * i18n keys picked from those fields, so the reducer and the trace chip
 * work the same for real and scripted runs. Never tool inputs or outputs.
 */

const PHASE_LABEL: Partial<Record<AgentPhase, string>> = {
  understanding: 'ai.trace.phase.understanding',
  retrieving_context: 'ai.trace.phase.retrievingContext',
  planning: 'ai.trace.phase.planning',
  // `executing_tools` shows as the tool rows themselves.
  evaluating: 'ai.trace.phase.evaluating',
  responding: 'ai.trace.phase.responding',
}

const TOOL_KEY: Record<string, string> = {
  'places.search': 'placesSearch',
  // Search and nearby are one step to the person: one row, however many rounds.
  'places.nearby': 'placesSearch',
  'places.details': 'placesDetails',
  'categories.list': 'categoriesList',
  'areas.resolve': 'areasResolve',
}

const toolKey = (tool: string) => TOOL_KEY[tool] ?? 'generic'

/** `ai.trace.done.*` takes a count; the others are fixed sentences. */
const COUNTED = new Set(['placesSearch'])

/** The finished-step sentence of a tool: counts only. */
export function toolSummary(
  tool: string,
  ok: boolean,
  resultCount: number | null,
): { key: string; params: Record<string, string | number> } {
  if (!ok) return { key: 'ai.trace.toolFailed', params: {} }
  const k = toolKey(tool)
  if (COUNTED.has(k) && resultCount !== null)
    return { key: 'ai.trace.done.found', params: { count: resultCount } }
  return { key: `ai.trace.done.${k}`, params: {} }
}

/** Adds the trace wording to a step event. Every other event passes through unchanged. */
export function withTraceLabels(event: AiStreamEvent): AiStreamEvent {
  switch (event.type) {
    case 'agent.thinking': {
      const labelKey = PHASE_LABEL[event.payload.phase]
      if (!labelKey || event.payload.labelKey) return event
      return { ...event, payload: { ...event.payload, labelKey, params: {} } }
    }
    case 'tool.started': {
      if (event.payload.labelKey) return event
      return {
        ...event,
        payload: {
          ...event.payload,
          labelKey: `ai.trace.tool.${toolKey(event.payload.tool)}`,
          params: {},
        },
      }
    }
    case 'tool.completed': {
      if (event.payload.summaryKey) return event
      const { key, params } = toolSummary(
        event.payload.tool,
        event.payload.ok,
        event.payload.resultCount,
      )
      return {
        ...event,
        payload: { ...event.payload, summaryKey: key, params },
      }
    }
    default:
      return event
  }
}
