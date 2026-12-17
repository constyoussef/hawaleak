/**
 * Scripted stand-in for the AI stream client (expo-workspace-integration.md
 * section 4). Picks a scenario from the user's words and emits a realistic
 * event sequence with delays. No network. Dev prototype only.
 */
import { paperResults, pharmacyResults } from './mockData'
import { ai } from '@/i18n/ai'
import { NEED } from '@/i18n/aiSample'
import {
  ARABIC_KEYWORDS,
  LATIN_KEYWORDS,
  normalise,
  tokensOf,
  type KeywordScenario,
} from '@/i18n/aiKeywords'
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
  ResumeStreamParams,
  PlaceCardItem,
  RunCompletedPayload,
  UserPart,
} from './types'

export { normalise }

export type ScenarioId = KeywordScenario | 'other'

const ORDER: KeywordScenario[] = [
  'openOnly',
  'nearest',
  'medicine',
  'paper',
  'nothing',
  'location',
]

const matches = (id: KeywordScenario, norm: string, tokens: string[]) =>
  ARABIC_KEYWORDS[id].some((k) => norm.includes(k)) ||
  LATIN_KEYWORDS[id].some((k) =>
    k.includes(' ')
      ? norm.includes(k)
      : tokens.some((t) => t === k || t.startsWith(k)),
  )

/**
 * Which scripted flow answers this text. The location gate (scenario
 * `location`) only fires while the location is off. With a location and no
 * keyword, the prototype continues into `paper` (the "use my location" path).
 * `openOnly` and `nearest` are the follow-up chips: they re-rank the last results.
 */
export function selectScenario(
  text: string,
  location: LocationContext,
): ScenarioId {
  const norm = normalise(text)
  const tokens = tokensOf(norm)
  const hit = ORDER.find((id) => matches(id, norm, tokens))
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
  /** Mock memory: the cards of the previous answer, for the follow-up chips. */
  lastCards: PlaceCardItem[]
}

const DELTA_MS = 40
const PART_MS = 250
const CHUNK = 7

type Params = Record<string, string | number>

const STATUS_KEY: Record<AgentPhase, string> = {
  understanding: 'ai.status.understanding',
  retrieving_context: 'ai.status.retrievingContext',
  planning: 'ai.status.planning',
  executing_tools: 'ai.status.searching',
  evaluating: 'ai.status.comparing',
  responding: 'ai.status.responding',
}

/** An agent.thinking event; with a `label` it shows as a row of the trace. */
const think = (
  phase: AgentPhase,
  delay: number,
  label?: { key: string; params?: Params },
  iteration = 0,
): Step => ({
  delay,
  body: {
    type: 'agent.thinking',
    payload: {
      phase,
      statusKey: STATUS_KEY[phase],
      iteration,
      ...(label ? { labelKey: label.key, params: label.params ?? {} } : {}),
    },
  },
})

interface ToolOpts {
  id: string
  tool: AiToolName
  label: string
  params: Params
  /** Delay before the tool starts, and how long it runs. */
  startAfter: number
  runMs: number
  summary: string
  summaryParams: Params
  resultCount: number
}

function tool(o: ToolOpts): Step[] {
  return [
    {
      delay: o.startAfter,
      body: {
        type: 'tool.started',
        payload: {
          toolExecutionId: o.id,
          tool: o.tool,
          statusKey: 'ai.status.searching',
          iteration: 1,
          labelKey: o.label,
          params: o.params,
        },
      },
    },
    {
      delay: o.runMs,
      body: {
        type: 'tool.completed',
        payload: {
          toolExecutionId: o.id,
          tool: o.tool,
          ok: true,
          durationMs: o.runMs,
          resultCount: o.resultCount,
          failureKind: null,
          summaryKey: o.summary,
          params: o.summaryParams,
        },
      },
    },
  ]
}

/** The scripts write short payloads; the wire always sends every key (`null` when empty). */
function wirePayload(
  type: UserPart['type'],
  payload: Record<string, unknown>,
): Record<string, unknown> {
  if (type === 'notice') return { params: null, ...payload }
  if (type === 'place_cards') return { headingKey: null, ...payload }
  if (type === 'clarification') {
    const options = (payload.options as Array<Record<string, unknown>>).map(
      (o) => ({
        labelKey: null,
        label: null,
        ...o,
      }),
    )
    return { questionKey: null, text: null, ...payload, options }
  }
  return payload
}

const part = <T extends UserPart['type']>(
  ctx: Ctx,
  type: T,
  ordinal: number,
  payload: Record<string, unknown>,
): UserPart =>
  ({
    partId: `${ctx.runId}-${type}-${ordinal}`,
    messageId: ctx.assistantMessageId,
    ordinal,
    type,
    schemaVersion: 1,
    payload: wirePayload(type, payload),
    createdAt: ctx.now.toISOString(),
  }) as unknown as UserPart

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

const notice = (
  ctx: Ctx,
  ordinal: number,
  key: NoticeKey,
  level: 'info' | 'warning',
  radiusKm?: number,
): Step =>
  upsert(
    part(ctx, 'notice', ordinal, {
      noticeKey: key,
      level,
      ...(radiusKm !== undefined ? { params: { radiusKm } } : {}),
    }),
  )

const cardsPart = (
  ctx: Ctx,
  ordinal: number,
  items: PlaceCardItem[],
  radiusKm: number,
): Step =>
  upsert(
    part(ctx, 'place_cards', ordinal, {
      items,
      headingKey: 'ai.results.heading.nearby',
      searchedRadiusKm: radiusKm,
    }),
  )

const proposals = (ctx: Ctx, ordinal: number, items: PlaceCardItem[]): Step =>
  upsert(
    part(ctx, 'action_proposal', ordinal, {
      items: items.flatMap((c) => [
        {
          action: 'directions' as const,
          placeId: c.placeId,
          labelKey: 'ai.action.directions',
        },
        ...(c.phone
          ? [
              {
                action: 'call' as const,
                placeId: c.placeId,
                labelKey: 'ai.action.call',
              },
            ]
          : []),
        ...(c.whatsapp
          ? [
              {
                action: 'whatsapp' as const,
                placeId: c.placeId,
                labelKey: 'ai.action.whatsapp',
              },
            ]
          : []),
      ]),
    }),
  )

const mapPart = (ctx: Ctx, ordinal: number, cards: PlaceCardItem[]): Step =>
  upsert(
    part(ctx, 'map', ordinal, {
      pins: cards.map((c, i) => ({
        placeId: c.placeId,
        lat: c.lat,
        lng: c.lng,
        rank: i + 1,
      })),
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

const understood = (need: string) =>
  think('understanding', 450, { key: 'ai.trace.understood', params: { need } })
const locating = () =>
  think('retrieving_context', 550, { key: 'ai.trace.locating' })
const ranking = (key = 'ai.trace.ranking') => think('evaluating', 350, { key })
const responding = () => think('responding', 450)

/** A pharmacy-only answer never shows "may have it": the medicine note travels with it. */
const isMedicine = (cards: PlaceCardItem[]) =>
  cards.length > 0 && cards.every((c) => c.categorySlug === 'pharmacy')

export function buildScript(scenario: ScenarioId, ctx: Ctx): Step[] {
  switch (scenario) {
    case 'paper': {
      const cards = paperResults(ctx.now)
      return [
        understood(NEED.paper),
        locating(),
        ...tool({
          id: 't1',
          tool: 'places.nearby',
          label: 'ai.trace.searchStationery',
          params: { radiusKm: 1 },
          startAfter: 300,
          runMs: 750,
          summary: 'ai.trace.foundFew',
          summaryParams: { radiusKm: 3 },
          resultCount: 1,
        }),
        ...tool({
          id: 't2',
          tool: 'places.search',
          label: 'ai.trace.searchStationery',
          params: { radiusKm: 3 },
          startAfter: 300,
          runMs: 900,
          summary: 'ai.trace.checked',
          summaryParams: { radiusKm: 3, checked: 14, matching: cards.length },
          resultCount: cards.length,
        }),
        ranking(),
        responding(),
        notice(ctx, 0, 'radiusWidened', 'info', 3),
        ...textSteps(ctx, 1, ai.reply.paper),
        cardsPart(ctx, 2, cards, 3),
        mapPart(ctx, 3, cards),
        proposals(ctx, 4, cards.slice(0, 1)),
        done('answered'),
      ]
    }
    case 'medicine': {
      const cards = pharmacyResults(ctx.now)
      return [
        understood(NEED.medicine),
        locating(),
        ...tool({
          id: 't1',
          tool: 'places.nearby',
          label: 'ai.trace.searchPharmacies',
          params: { radiusKm: 1 },
          startAfter: 300,
          runMs: 1000,
          summary: 'ai.trace.checked',
          summaryParams: { radiusKm: 1, checked: 6, matching: cards.length },
          resultCount: cards.length,
        }),
        ranking('ai.trace.sortOpen'),
        responding(),
        notice(ctx, 0, 'medicineUnknown', 'warning'),
        ...textSteps(ctx, 1, ai.reply.medicine),
        cardsPart(ctx, 2, cards, 1),
        mapPart(ctx, 3, cards),
        proposals(ctx, 4, cards.slice(0, 2)),
        done('answered'),
      ]
    }
    case 'nothing':
      return [
        understood(NEED.nothing),
        locating(),
        ...tool({
          id: 't1',
          tool: 'places.nearby',
          label: 'ai.trace.searchGeneral',
          params: { radiusKm: 1 },
          startAfter: 300,
          runMs: 650,
          summary: 'ai.trace.widenNone',
          summaryParams: { radiusKm: 3 },
          resultCount: 0,
        }),
        ...tool({
          id: 't2',
          tool: 'places.search',
          label: 'ai.trace.searchGeneral',
          params: { radiusKm: 3 },
          startAfter: 250,
          runMs: 650,
          summary: 'ai.trace.widenNone',
          summaryParams: { radiusKm: 7 },
          resultCount: 0,
        }),
        ...tool({
          id: 't3',
          tool: 'places.search',
          label: 'ai.trace.searchGeneral',
          params: { radiusKm: 7 },
          startAfter: 250,
          runMs: 700,
          summary: 'ai.trace.noneFound',
          summaryParams: { radiusKm: 15 },
          resultCount: 0,
        }),
        responding(),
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
    case 'openOnly': {
      const before =
        ctx.lastCards.length > 0 ? ctx.lastCards : paperResults(ctx.now)
      const open = before.filter((c) => c.openNow === true)
      return [
        think('understanding', 400, { key: 'ai.trace.understoodFollow' }),
        think('evaluating', 700, {
          key: 'ai.trace.filterOpen',
          params: { checked: before.length, matching: open.length },
        }),
        ranking(),
        responding(),
        ...(isMedicine(open)
          ? [notice(ctx, 0, 'medicineUnknown', 'warning')]
          : []),
        ...textSteps(ctx, 1, ai.reply.openOnly),
        cardsPart(ctx, 2, open, 3),
        mapPart(ctx, 3, open),
        proposals(ctx, 4, open.slice(0, 1)),
        done('answered'),
      ]
    }
    case 'nearest': {
      const before =
        ctx.lastCards.length > 0 ? ctx.lastCards : paperResults(ctx.now)
      const first = [...before]
        .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
        .slice(0, 1)
      return [
        think('understanding', 400, { key: 'ai.trace.understoodFollow' }),
        think('evaluating', 600, { key: 'ai.trace.pickNearest' }),
        responding(),
        ...(isMedicine(first)
          ? [notice(ctx, 0, 'medicineUnknown', 'warning')]
          : []),
        ...textSteps(ctx, 1, ai.reply.nearest),
        cardsPart(ctx, 2, first, 3),
        proposals(ctx, 3, first),
        done('answered'),
      ]
    }
    case 'location':
      return [
        think('understanding', 450, { key: 'ai.trace.understoodNone' }),
        think('retrieving_context', 600, { key: 'ai.trace.needLocation' }),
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
        think('understanding', 600, { key: 'ai.trace.understoodNone' }),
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

export function createMockStreamClient(
  options: { speed?: number } = {},
): MockStreamClient {
  const speed = options.speed ?? 1
  /** Mock memory: the cards of the last answer, for the follow-up chips. */
  let lastCards: PlaceCardItem[] = []
  const runs = new Map<string, ActiveRun>()

  function open(
    params: OpenStreamParams,
    handlers: AiStreamHandlers,
  ): AiStreamHandle {
    runCounter += 1
    const runId = `run-${runCounter}`
    const startedAt = new Date()
    const ctx: Ctx = {
      runId,
      conversationId: params.conversationId,
      userMessageId: `${runId}-user`,
      assistantMessageId: `${runId}-assistant`,
      now: startedAt,
      lastCards,
    }
    const script = buildScript(
      selectScenario(params.text, params.location),
      ctx,
    )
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
      if (
        event.type === 'workspace.updated' &&
        event.payload.op === 'upsert_part'
      ) {
        partsShown += 1
        if (event.payload.part.type === 'place_cards')
          lastCards = event.payload.part.payload.items
      }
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
        if (event.type === 'run.failed')
          handlers.onEnd({ kind: 'terminal', event })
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
      run.timer = setTimeout(
        () => {
          run.timer = null
          if (run.closed) return
          let body = step.body
          if (body.type === 'run.completed') {
            body = {
              type: 'run.completed',
              payload: {
                ...body.payload,
                assistantMessageId: ctx.assistantMessageId,
                toolCalls: script.filter((s) => s.body.type === 'tool.started')
                  .length,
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
        },
        Math.max(0, step.delay / speed),
      )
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

  /** The scripted run has no buffer to re-attach to: the run is already over for the client. */
  function resume(
    _params: ResumeStreamParams,
    handlers: AiStreamHandlers,
  ): AiStreamHandle {
    handlers.onEnd({ kind: 'cursor_expired' })
    return { close: () => undefined }
  }

  return {
    open,
    resume,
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
