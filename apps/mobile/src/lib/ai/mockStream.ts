/**
 * Scripted stand-in for the AI stream client (expo-workspace-integration.md
 * section 4). Picks a scenario from the user's words and emits a realistic
 * event sequence with delays. No network. Dev prototype only.
 */
import { paperResults, pharmacyResults } from './mockData'
import { ai } from '@/i18n/ai'
import { ARABIC_KEYWORDS, LATIN_KEYWORDS, normalise, tokensOf, type KeywordScenario } from '@/i18n/aiKeywords'

export { normalise }
import type {
  AgentPhase,
  AiStreamClient,
  AiStreamEvent,
  AiStreamHandle,
  AiStreamHandlers,
  AiToolName,
  LocationContext,
  NoticeKey,
  OpenStreamParams,
  PlaceCardItem,
  RunCompletedPayload,
  UserPart,
} from './types'

export type ScenarioId = 'paper' | 'medicine' | 'nothing' | 'location' | 'other'

const ORDER: KeywordScenario[] = ['medicine', 'paper', 'nothing', 'location']

/**
 * Which scripted flow answers this text. The location gate (scenario
 * `location`) only fires while the location is off. With a location and no
 * keyword, the prototype continues into `paper` (the "use my location" path).
 */
export function selectScenario(text: string, location: LocationContext): ScenarioId {
  const norm = normalise(text)
  const tokens = tokensOf(norm)
  const hit = ORDER.find(
    (id) =>
      ARABIC_KEYWORDS[id].some((k) => norm.includes(k)) ||
      LATIN_KEYWORDS[id].some((k) => tokens.some((t) => t === k || t.startsWith(k))),
  )
  if (hit === 'location') return location.mode === 'none' ? 'location' : 'paper'
  if (hit) return hit
  return location.mode === 'none' ? 'other' : 'paper'
}

// ---- script building -----------------------------------------------------------

type Body = AiStreamEvent extends infer E
  ? E extends AiStreamEvent
    ? { type: E['type']; payload: E['payload'] }
    : never
  : never

interface Step {
  delay: number
  body: Body
}

interface Ctx {
  runId: string
  conversationId: string
  userMessageId: string
  assistantMessageId: string
  now: Date
}

const STATUS_MS = 750
const DELTA_MS = 55
const PART_MS = 350
const CHUNK = 7

const STATUS_KEY: Record<string, string> = {
  understanding: 'ai.status.understanding',
  retrieving_context: 'ai.status.retrievingContext',
  planning: 'ai.status.planning',
  executing_tools: 'ai.status.searching',
  evaluating: 'ai.status.comparing',
  responding: 'ai.status.responding',
}

const thinking = (phase: AgentPhase, iteration = 0, delay = STATUS_MS): Step => ({
  delay,
  body: { type: 'agent.thinking', payload: { phase, statusKey: STATUS_KEY[phase] ?? '', iteration } },
})

function toolPair(id: string, tool: AiToolName, resultCount: number): Step[] {
  return [
    {
      delay: 200,
      body: {
        type: 'tool.started',
        payload: { toolExecutionId: id, tool, statusKey: 'ai.status.searching', iteration: 1 },
      },
    },
    {
      delay: STATUS_MS,
      body: {
        type: 'tool.completed',
        payload: { toolExecutionId: id, tool, ok: true, durationMs: STATUS_MS, resultCount, failureKind: null },
      },
    },
  ]
}

const part = <T extends UserPart['type']>(
  ctx: Ctx,
  type: T,
  ordinal: number,
  payload: Extract<UserPart, { type: T }>['payload'],
): UserPart =>
  ({
    partId: `${ctx.runId}-${type}-${ordinal}`,
    messageId: ctx.assistantMessageId,
    ordinal,
    type,
    schemaVersion: 1,
    payload,
    createdAt: ctx.now.toISOString(),
  }) as UserPart

const upsert = (p: UserPart, delay = PART_MS): Step => ({
  delay,
  body: { type: 'workspace.updated', payload: { op: 'upsert_part', part: p } },
})

/** Streams `text` as deltas, then commits it with the authoritative upsert. */
function textSteps(ctx: Ctx, ordinal: number, text: string): Step[] {
  const final = part(ctx, 'text', ordinal, { text })
  const steps: Step[] = []
  for (let i = 0, n = 0; i < text.length; i += CHUNK, n += 1) {
    steps.push({
      delay: DELTA_MS,
      body: {
        type: 'message.delta',
        payload: {
          messageId: ctx.assistantMessageId,
          partId: final.partId,
          ordinal: n,
          textDelta: text.slice(i, i + CHUNK),
        },
      },
    })
  }
  steps.push(upsert(final, DELTA_MS))
  return steps
}

const notice = (ctx: Ctx, ordinal: number, key: NoticeKey, level: 'info' | 'warning', radiusKm?: number): Step =>
  upsert(
    part(ctx, 'notice', ordinal, {
      noticeKey: key,
      level,
      ...(radiusKm !== undefined ? { params: { radiusKm } } : {}),
    }),
  )

const proposals = (ctx: Ctx, ordinal: number, items: PlaceCardItem[]): Step =>
  upsert(
    part(ctx, 'action_proposal', ordinal, {
      items: items.flatMap((c) => [
        { action: 'directions' as const, placeId: c.placeId, labelKey: 'ai.action.directions' },
        ...(c.phone ? [{ action: 'call' as const, placeId: c.placeId, labelKey: 'ai.action.call' }] : []),
        ...(c.whatsapp
          ? [{ action: 'whatsapp' as const, placeId: c.placeId, labelKey: 'ai.action.whatsapp' }]
          : []),
      ]),
    }),
  )

const mapPart = (ctx: Ctx, ordinal: number, cards: PlaceCardItem[]): Step =>
  upsert(
    part(ctx, 'map', ordinal, {
      pins: cards.map((c, i) => ({ placeId: c.placeId, lat: c.lat, lng: c.lng, rank: i + 1 })),
      bounds: null,
      showUserLocation: true,
    }),
  )

const done = (outcome: RunCompletedPayload['outcome']): Step => ({
  delay: PART_MS,
  body: {
    type: 'run.completed',
    payload: {
      state: 'completed',
      assistantMessageId: '',
      outcome,
      toolCalls: 0,
      durationMs: 0,
      completedAt: '',
    },
  },
})

export function buildScript(scenario: ScenarioId, ctx: Ctx): Step[] {
  const head: Step[] = [thinking('understanding', 0, 400)]
  switch (scenario) {
    case 'paper': {
      const cards = paperResults(ctx.now)
      return [
        ...head,
        thinking('retrieving_context'),
        thinking('planning'),
        ...toolPair('t1', 'places.nearby', 0),
        thinking('planning', 1),
        ...toolPair('t2', 'places.search', cards.length),
        thinking('responding', 1),
        notice(ctx, 0, 'radiusWidened', 'info', 3),
        ...textSteps(ctx, 1, ai.reply.paper),
        upsert(part(ctx, 'place_cards', 2, { items: cards, headingKey: 'ai.results.heading.nearby', searchedRadiusKm: 3 })),
        mapPart(ctx, 3, cards),
        proposals(ctx, 4, cards.slice(0, 1)),
        done('answered'),
      ]
    }
    case 'medicine': {
      const cards = pharmacyResults(ctx.now)
      return [
        ...head,
        thinking('retrieving_context'),
        ...toolPair('t1', 'places.nearby', cards.length),
        thinking('responding', 1),
        notice(ctx, 0, 'medicineUnknown', 'warning'),
        ...textSteps(ctx, 1, ai.reply.medicine),
        upsert(part(ctx, 'place_cards', 2, { items: cards, headingKey: 'ai.results.heading.nearby', searchedRadiusKm: 1 })),
        proposals(ctx, 3, cards.slice(0, 2)),
        done('answered'),
      ]
    }
    case 'nothing':
      return [
        ...head,
        thinking('retrieving_context'),
        ...toolPair('t1', 'places.nearby', 0),
        thinking('planning', 1),
        ...toolPair('t2', 'places.search', 0),
        thinking('responding', 1),
        notice(ctx, 0, 'nothingFound', 'info', 15),
        ...textSteps(ctx, 1, ai.reply.nothing),
        upsert(
          part(ctx, 'clarification', 2, {
            askFor: 'other',
            options: [{ id: 'choose_area', labelKey: 'ai.clarify.chooseArea' }],
            allowFreeText: true,
          }),
        ),
        done('no_results'),
      ]
    case 'location':
      return [
        ...head,
        thinking('retrieving_context'),
        ...textSteps(ctx, 0, ai.reply.location),
        upsert(
          part(ctx, 'clarification', 1, {
            askFor: 'location',
            questionKey: 'ai.clarify.whereAreYou',
            options: [
              { id: 'use_location', labelKey: 'ai.clarify.useMyLocation' },
              { id: 'choose_area', labelKey: 'ai.clarify.chooseArea' },
            ],
            allowFreeText: true,
          }),
        ),
        done('clarification'),
      ]
    default:
      return [
        ...head,
        ...textSteps(ctx, 0, ai.reply.fallback),
        upsert(
          part(ctx, 'clarification', 1, {
            askFor: 'item',
            questionKey: 'ai.clarify.whichNeed',
            options: [
              { id: 'paper', labelKey: 'ai.suggestion.paper' },
              { id: 'medicine', labelKey: 'ai.suggestion.medicine' },
              { id: 'laptop', labelKey: 'ai.suggestion.laptop' },
              { id: 'place', labelKey: 'ai.suggestion.place' },
            ],
            allowFreeText: true,
          }),
        ),
        done('clarification'),
      ]
  }
}

// ---- the client ----------------------------------------------------------------

export interface MockStreamClient extends AiStreamClient {
  /** POST /ai/runs/:runId/cancel in the real client. Ends the run with state 'cancelled'. */
  cancel: (runId: string) => void
}

interface ActiveRun {
  timer: ReturnType<typeof setTimeout> | null
  handlers: AiStreamHandlers
  fail: (state: 'cancelled') => void
  closed: boolean
}

let runCounter = 0

export function createMockStreamClient(options: { speed?: number } = {}): MockStreamClient {
  const speed = options.speed ?? 1
  const runs = new Map<string, ActiveRun>()

  function open(params: OpenStreamParams, handlers: AiStreamHandlers): AiStreamHandle {
    runCounter += 1
    const runId = `run-${runCounter}`
    const startedAt = new Date()
    const ctx: Ctx = {
      runId,
      conversationId: params.conversationId,
      userMessageId: `${runId}-user`,
      assistantMessageId: `${runId}-assistant`,
      now: startedAt,
    }
    const script = buildScript(selectScenario(params.text, params.location), ctx)
    let seq = 0
    let partsShown = 0
    let index = -1

    const emit = (body: Body) => {
      seq += 1
      const event = {
        id: `${runId}:${seq}`,
        runId,
        conversationId: ctx.conversationId,
        seq,
        at: new Date().toISOString(),
        ...body,
      } as AiStreamEvent
      if (event.type === 'workspace.updated' && event.payload.op === 'upsert_part') partsShown += 1
      handlers.onEvent(event)
      return event
    }

    const run: ActiveRun = {
      timer: null,
      handlers,
      closed: false,
      fail: () => {
        if (run.timer) clearTimeout(run.timer)
        run.timer = null
        const event = emit({
          type: 'run.failed',
          payload: {
            state: 'cancelled',
            reason: 'cancelled',
            errorKey: 'ai.error.cancelled',
            retryable: false,
            hasPartialParts: partsShown > 0,
            failedAt: new Date().toISOString(),
          },
        })
        runs.delete(runId)
        if (event.type === 'run.failed') handlers.onEnd({ kind: 'terminal', event })
      },
    }
    runs.set(runId, run)

    emit({
      type: 'run.started',
      payload: {
        userMessageId: ctx.userMessageId,
        assistantMessageId: ctx.assistantMessageId,
        state: 'running',
        startedAt: startedAt.toISOString(),
        deadlineAt: new Date(startedAt.getTime() + 60_000).toISOString(),
        locale: params.locale,
      },
    })

    const next = () => {
      index += 1
      const step = script[index]
      if (!step) return
      run.timer = setTimeout(() => {
        run.timer = null
        if (run.closed) return
        let body = step.body
        if (body.type === 'run.completed') {
          body = {
            type: 'run.completed',
            payload: {
              ...body.payload,
              assistantMessageId: ctx.assistantMessageId,
              toolCalls: script.filter((s) => s.body.type === 'tool.started').length,
              durationMs: Date.now() - startedAt.getTime(),
              completedAt: new Date().toISOString(),
            },
          }
        }
        const event = emit(body)
        if (event.type === 'run.completed') {
          runs.delete(runId)
          handlers.onEnd({ kind: 'terminal', event })
        } else next()
      }, Math.max(0, step.delay / speed))
    }
    next()

    return {
      close: () => {
        run.closed = true
        if (run.timer) clearTimeout(run.timer)
        runs.delete(runId)
        handlers.onEnd({ kind: 'aborted' })
      },
    }
  }

  return {
    open,
    cancel: (runId) => runs.get(runId)?.fail('cancelled'),
    close: () => {
      for (const run of [...runs.values()]) {
        run.closed = true
        if (run.timer) clearTimeout(run.timer)
        run.handlers.onEnd({ kind: 'aborted' })
      }
      runs.clear()
    },
  }
}
