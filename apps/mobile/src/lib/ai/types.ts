/**
 * Mirror of the spec (docs/architecture/hawaleak-ai/streaming-protocol.md
 * sections 3, 5 and 12); moves to packages/types/src/ai in Phase 4.
 * Prototype subset: approval.required, product_cards and tool-name detail
 * stay out until they are built.
 */

export type AiEventType =
  | 'run.started'
  | 'agent.thinking'
  | 'tool.started'
  | 'tool.completed'
  | 'message.delta'
  | 'workspace.updated'
  | 'run.completed'
  | 'run.failed'
  | 'heartbeat'

/** The README envelope. */
export interface AiEvent<TType extends AiEventType, TPayload> {
  id: `${string}:${number}` // `<runId>:<seq>`
  type: TType
  runId: string
  conversationId: string
  seq: number // real events: 1, 2, 3 ... gapless. heartbeat: 0
  at: string // ISO-8601 UTC
  payload: TPayload
}

export type AgentPhase =
  | 'understanding'
  | 'retrieving_context'
  | 'planning'
  | 'executing_tools'
  | 'evaluating'
  | 'responding'

export type AiToolName =
  | 'places.search'
  | 'places.nearby'
  | 'places.details'
  | 'categories.list'
  | 'areas.resolve'
  | 'catalog.search'

export type ToolFailureKind =
  | 'timeout'
  | 'upstream_error'
  | 'invalid_input'
  | 'rate_limited'
  | 'unavailable'
  | 'cancelled'

// ---- payloads ---------------------------------------------------------------

export interface RunStartedPayload {
  userMessageId: string
  assistantMessageId: string
  state: 'running'
  startedAt: string
  deadlineAt: string
  locale: 'ar' | 'en'
}

export interface AgentThinkingPayload {
  phase: AgentPhase
  statusKey: string // `ai.status.*`, never free text
  iteration: number
  /** [mock-only, proposed spec addition] A trace sentence key (`ai.trace.*`). A thinking event without it is not a visible step. */
  labelKey?: string
  /** [mock-only, proposed spec addition] Safe values for the sentence: counts, radius, the need in the user's own words. */
  params?: Record<string, string | number>
}

export interface ToolStartedPayload {
  toolExecutionId: string
  tool: AiToolName
  statusKey: string
  iteration: number
  /** [mock-only, proposed spec addition] Trace sentence key and values, as on `agent.thinking`. */
  labelKey?: string
  params?: Record<string, string | number>
}

export interface ToolCompletedPayload {
  toolExecutionId: string
  tool: AiToolName
  ok: boolean
  durationMs: number
  resultCount: number | null
  failureKind: ToolFailureKind | null
  /** [mock-only, proposed spec addition] The sentence of the finished step (counts only, never tool output). */
  summaryKey?: string
  params?: Record<string, string | number>
}

export interface MessageDeltaPayload {
  messageId: string
  partId: string
  ordinal: number // 0, 1, 2 ... per partId, gapless
  textDelta: string
}

export type WorkspaceLayoutMode =
  | 'conversation'
  | 'results'
  | 'map'
  | 'comparison'
  | 'detail'

export type WorkspaceUpdatedPayload =
  | { op: 'upsert_part'; part: UserPart }
  | { op: 'remove_part'; partId: string }
  | { op: 'set_layout'; layout: WorkspaceLayoutMode }

export type RunFailReason =
  | 'cancelled'
  | 'deadline_exceeded'
  | 'tool_limit'
  | 'iteration_limit'
  | 'token_budget'
  | 'cost_budget'
  | 'provider_unavailable'
  | 'provider_error'
  | 'tools_unavailable'
  | 'tool_auth'
  | 'persistence'
  | 'internal_error'
  | 'interrupted'
  | 'service_restart'
  | 'service_shutdown'

export interface RunCompletedPayload {
  state: 'completed'
  assistantMessageId: string
  outcome: 'answered' | 'partial_results' | 'no_results' | 'clarification'
  toolCalls: number
  durationMs: number
  completedAt: string
}

export interface RunFailedPayload {
  state: 'failed' | 'cancelled' | 'interrupted'
  reason: RunFailReason
  errorKey: string // `ai.error.*`
  retryable: boolean
  hasPartialParts: boolean
  failedAt: string
}

export type HeartbeatPayload = Record<string, never>

export type RunStartedEvent = AiEvent<'run.started', RunStartedPayload>
export type AgentThinkingEvent = AiEvent<'agent.thinking', AgentThinkingPayload>
export type ToolStartedEvent = AiEvent<'tool.started', ToolStartedPayload>
export type ToolCompletedEvent = AiEvent<'tool.completed', ToolCompletedPayload>
export type MessageDeltaEvent = AiEvent<'message.delta', MessageDeltaPayload>
export type WorkspaceUpdatedEvent = AiEvent<
  'workspace.updated',
  WorkspaceUpdatedPayload
>
export type RunCompletedEvent = AiEvent<'run.completed', RunCompletedPayload>
export type RunFailedEvent = AiEvent<'run.failed', RunFailedPayload>
export type HeartbeatEvent = AiEvent<'heartbeat', HeartbeatPayload>

export type AiStreamEvent =
  | RunStartedEvent
  | AgentThinkingEvent
  | ToolStartedEvent
  | ToolCompletedEvent
  | MessageDeltaEvent
  | WorkspaceUpdatedEvent
  | RunCompletedEvent
  | RunFailedEvent
  | HeartbeatEvent

export type TerminalEvent = RunCompletedEvent | RunFailedEvent

export const isTerminal = (e: AiStreamEvent): e is TerminalEvent =>
  e.type === 'run.completed' || e.type === 'run.failed'

// ---- user-visible parts (section 5) -------------------------------------------

export type UserPartType =
  | 'text'
  | 'status'
  | 'place_cards'
  | 'map'
  | 'comparison'
  | 'action_proposal'
  | 'clarification'
  | 'notice'
  | 'error'

interface PartBase<TType extends UserPartType, TPayload> {
  partId: string
  messageId: string
  ordinal: number
  type: TType
  schemaVersion: 1
  payload: TPayload
  createdAt: string
}

export interface TextPayload {
  text: string
}

export interface StatusPayload {
  statusKey: string
  params?: Record<string, string | number>
}

export type MatchReason = 'name' | 'category' | 'offering' | 'district'
export type AvailabilityState =
  | 'verified'
  | 'business_reported'
  | 'unknown'
  | 'outdated'
export type Confidence = 'high' | 'medium' | 'low'

export interface PlaceCardItem {
  placeId: string
  name: string
  nameAr: string | null
  categorySlug: string
  lat: number
  lng: number
  distanceKm: number | null
  distanceKind: 'straight_line'
  openNow: boolean | null
  closesAt: string | null
  opensAt: string | null
  phone?: string
  whatsapp?: string
  matchReason: MatchReason
  matchedOffering?: string
  availability: AvailabilityState
  availabilityCheckedAt: string | null
  confidence: Confidence
}

export interface PlaceCardsPayload {
  items: PlaceCardItem[]
  headingKey?: string
  searchedRadiusKm: number | null
}

export interface MapPin {
  placeId: string
  lat: number
  lng: number
  rank: number
}
export interface MapBounds {
  south: number
  west: number
  north: number
  east: number
}
export interface MapPayload {
  pins: MapPin[]
  bounds: MapBounds | null
  showUserLocation: boolean
}

export type ComparisonValue = string | number | boolean | null
export interface ComparisonRow {
  key: string
  labelKey?: string
  label?: { ar: string; en: string }
  values: Record<string, ComparisonValue>
}
export interface ComparisonPayload {
  placeIds: string[]
  rows: ComparisonRow[]
}

export type ClientAction =
  | 'open_place'
  | 'directions'
  | 'call'
  | 'whatsapp'
  | 'save_place'
export interface ActionProposalItem {
  action: ClientAction
  placeId: string
  labelKey: string // `ai.action.*`
}
export interface ActionProposalPayload {
  items: ActionProposalItem[]
}

export interface ClarificationOption {
  id: string
  labelKey?: string
  label?: string
}
export interface ClarificationPayload {
  askFor: 'location' | 'item' | 'other'
  questionKey?: string
  text?: string
  options: ClarificationOption[]
  allowFreeText: boolean
}

export type NoticeKey =
  | 'medicineUnknown'
  | 'availabilityUnknown'
  | 'partialResults'
  | 'radiusWidened'
  | 'hoursUnknown'
  | 'nothingFound'
  | 'resultsOutsideArea'
  | 'categoryNotAvailable'
  | 'locationApproximate'
export interface NoticePayload {
  noticeKey: NoticeKey
  level: 'info' | 'warning'
  params?: Record<string, string | number>
}

export interface ErrorPayload {
  errorKey: string
  retryable: boolean
}

export type UserPart =
  | PartBase<'text', TextPayload>
  | PartBase<'status', StatusPayload>
  | PartBase<'place_cards', PlaceCardsPayload>
  | PartBase<'map', MapPayload>
  | PartBase<'comparison', ComparisonPayload>
  | PartBase<'action_proposal', ActionProposalPayload>
  | PartBase<'clarification', ClarificationPayload>
  | PartBase<'notice', NoticePayload>
  | PartBase<'error', ErrorPayload>

export type PartOf<TType extends UserPartType> = Extract<
  UserPart,
  { type: TType }
>

/** A part or version the client does not know: rendered as the "update the app" notice. */
export interface UnknownPart {
  partId: string
  messageId: string
  ordinal: number
  type: string
  schemaVersion: number
  payload: unknown
  createdAt: string
}

// ---- workspace state (section 12.1) ---------------------------------------------

export type WorkspaceRunStatus =
  | 'idle'
  | 'streaming'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted'

export interface ToolRow {
  toolExecutionId: string
  tool: AiToolName
  statusKey: string
  state: 'running' | 'done' | 'failed'
  failureKind: ToolFailureKind | null
}

/** One row of the live agent trace, derived from thinking and tool events. */
export interface TraceStep {
  id: string
  kind: 'thinking' | 'tool'
  phase: AgentPhase | null
  tool: AiToolName | null
  labelKey: string
  params: Record<string, string | number>
  state: 'running' | 'done' | 'failed'
  durationMs: number | null
}

export interface WorkspaceState {
  conversationId: string | null
  runId: string | null
  status: WorkspaceRunStatus
  lastSeq: number
  statusKey: string | null
  tools: Record<string, ToolRow>
  parts: Record<string, UserPart | UnknownPart>
  order: string[]
  textBuffers: Record<string, { next: number; text: string }>
  layoutHint: WorkspaceLayoutMode | null
  layout: WorkspaceLayoutMode
  terminal: RunCompletedPayload | RunFailedPayload | null
  needsResume: boolean
  /** The visible steps of the current run, in order. Kept after the run ends (the collapsed trace chip). */
  trace: TraceStep[]
  traceStartedAt: string | null
  /** run.started to the terminal event, from the events' `at`. */
  traceDurationMs: number | null
  /** The widest radius named by a step of this run (feeds the radar). */
  searchRadiusKm: number | null
}

// ---- stream client (expo-workspace-integration.md section 4) ----------------------

export type LocationContext =
  | {
      mode: 'gps'
      lat: number
      lng: number
      accuracyM: number
      capturedAt: string
    }
  | { mode: 'area'; areaSlug: string }
  | { mode: 'none' }

export interface OpenStreamParams {
  conversationId: string
  text: string
  idempotencyKey: string
  location: LocationContext
  locale: 'ar' | 'en'
}

export type StreamEnd =
  | { kind: 'terminal'; event: TerminalEvent }
  | { kind: 'closed_early' }
  | { kind: 'aborted' }

export interface AiStreamHandlers {
  onEvent: (event: AiStreamEvent) => void
  onEnd: (end: StreamEnd) => void
}

export interface AiStreamHandle {
  /** Stops reading. Does NOT cancel the run on the server. */
  close: () => void
}

/** Prototype subset: `open` and `close`; `resume` arrives with the real client. */
export interface AiStreamClient {
  open: (params: OpenStreamParams, handlers: AiStreamHandlers) => AiStreamHandle
  close: () => void
}
