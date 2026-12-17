/**
 * Wire types come from `@hawaleak/types` (contract-tested against the
 * backend). This file re-exports them under the short names the AI
 * components use, and adds what only the app has: the workspace state, the
 * live trace and the stream client interface.
 */
import type {
  AiActionProposalItem,
  AiActionProposalPayload,
  AiAgentThinkingPayload,
  AiApprovalRequiredEvent,
  AiAvailabilityState,
  AiClarificationOption,
  AiClarificationPayload,
  AiClientAction,
  AiConfidence,
  AiErrorPayload,
  AiEvent,
  AiHeartbeatPayload,
  AiLocationContext,
  AiMapBounds,
  AiMapPayload,
  AiMapPin,
  AiMatchReason,
  AiMessageDeltaPayload,
  AiNoticeKey,
  AiNoticePayload,
  AiPlaceCardItem,
  AiPlaceCardsPayload,
  AiRunCompletedPayload,
  AiRunFailedPayload,
  AiRunFailReason,
  AiRunPhase,
  AiRunStartedPayload,
  AiStatusPayload,
  AiTextPayload,
  AiToolCompletedPayload,
  AiToolFailureKind,
  AiToolStartedPayload,
  AiUnknownPart,
  AiUserPart,
  AiUserPartType,
  AiWorkspaceLayoutMode,
  AiWorkspaceUpdatedPayload,
} from '@hawaleak/types'

export type AgentPhase = AiRunPhase
/** Tool names are open strings on the wire (`places.search`, ...). */
export type AiToolName = string
export type ToolFailureKind = AiToolFailureKind
export type RunFailReason = AiRunFailReason
export type WorkspaceLayoutMode = AiWorkspaceLayoutMode

/**
 * Optional trace wording riding on a step event. The backend does not send
 * it (only safe fields exist on the wire); the real stream client derives it
 * from phase, tool and counts (`traceLabels.ts`), and the scripted client
 * sets it directly.
 */
export interface TraceHints {
  /** A trace sentence key (`ai.trace.*`). A thinking event without it is not a visible step. */
  labelKey?: string
  /** The finished-step sentence (tool.completed). */
  summaryKey?: string
  params?: Record<string, string | number>
}

export type AiEventType =
  | 'run.started'
  | 'agent.thinking'
  | 'tool.started'
  | 'tool.completed'
  | 'message.delta'
  | 'workspace.updated'
  | 'approval.required'
  | 'run.completed'
  | 'run.failed'
  | 'heartbeat'

export type RunStartedPayload = AiRunStartedPayload
export type AgentThinkingPayload = AiAgentThinkingPayload &
  Pick<TraceHints, 'labelKey' | 'params'>
export type ToolStartedPayload = AiToolStartedPayload &
  Pick<TraceHints, 'labelKey' | 'params'> & { iteration?: number }
export type ToolCompletedPayload = AiToolCompletedPayload &
  Pick<TraceHints, 'summaryKey' | 'params'>
export type MessageDeltaPayload = AiMessageDeltaPayload
export type WorkspaceUpdatedPayload = AiWorkspaceUpdatedPayload
export type RunCompletedPayload = AiRunCompletedPayload
export type RunFailedPayload = AiRunFailedPayload
export type HeartbeatPayload = AiHeartbeatPayload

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
  | AiApprovalRequiredEvent
  | RunCompletedEvent
  | RunFailedEvent
  | HeartbeatEvent

export type TerminalEvent = RunCompletedEvent | RunFailedEvent

export const isTerminal = (e: AiStreamEvent): e is TerminalEvent =>
  e.type === 'run.completed' || e.type === 'run.failed'

// ---- user-visible parts ---------------------------------------------------------

export type UserPartType = AiUserPartType
export type UserPart = AiUserPart
export type UnknownPart = AiUnknownPart
export type PartOf<TType extends UserPartType> = Extract<
  UserPart,
  { type: TType }
>

export type TextPayload = AiTextPayload
export type StatusPayload = AiStatusPayload
export type MatchReason = AiMatchReason
export type AvailabilityState = AiAvailabilityState
export type Confidence = AiConfidence
export type PlaceCardItem = AiPlaceCardItem
export type PlaceCardsPayload = AiPlaceCardsPayload
export type MapPin = AiMapPin
export type MapBounds = AiMapBounds
export type MapPayload = AiMapPayload
export type ClientAction = AiClientAction
export type ActionProposalItem = AiActionProposalItem
export type ActionProposalPayload = AiActionProposalPayload
export type ClarificationOption = AiClarificationOption
export type ClarificationPayload = AiClarificationPayload
export type NoticeKey = AiNoticeKey
export type NoticePayload = AiNoticePayload
export type ErrorPayload = AiErrorPayload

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
  /** Rows with the same kind and group are one row: a search that runs in three rounds is one "searching" row. */
  groupKey?: string
  /** Every toolExecutionId folded into this row, so each `tool.completed` finds it. */
  execIds?: string[]
  /** The highest result count any round of this row reported. */
  peak?: number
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

export type LocationContext = AiLocationContext

export interface OpenStreamParams {
  conversationId: string
  text: string
  /** One uuid per user action; reused for every automatic retry of that send. */
  idempotencyKey: string
  location: LocationContext
  locale: 'ar' | 'en'
}

export interface ResumeStreamParams {
  runId: string
  /** The last seq already applied; null replays what the server still has. */
  afterSeq: number | null
}

/** What went wrong before or outside the stream, in the app's words. */
export interface AiClientError {
  /** HTTP status, or 0 for a network failure. */
  status: number
  /** The API's `code` when it sent one (`AI_RUN_ACTIVE`, ...). */
  code: string | null
  retryAfterS: number | null
}

export type StreamEnd =
  | { kind: 'terminal'; event: TerminalEvent }
  /** Our own `close()`. */
  | { kind: 'aborted' }
  /** 410 AI_CURSOR_EXPIRED: recover from run status and history. */
  | { kind: 'cursor_expired' }
  /** A non-retryable answer before or instead of a stream (409, 429, 404, ...). */
  | { kind: 'error'; error: AiClientError }
  /** Every reconnect attempt failed. */
  | { kind: 'lost' }

export type StreamConnection = 'live' | 'reconnecting'

export interface AiStreamHandlers {
  onEvent: (event: AiStreamEvent) => void
  onEnd: (end: StreamEnd) => void
  /** `reconnecting` after the first failed attempt, `live` again once a stream is open. */
  onConnection?: (state: StreamConnection, attempt: number) => void
}

export interface AiStreamHandle {
  /** Stops reading. Does NOT cancel the run on the server. */
  close: () => void
}

export interface AiStreamClient {
  /** POST /ai/conversations/:id/messages, then read the stream. */
  open: (params: OpenStreamParams, handlers: AiStreamHandlers) => AiStreamHandle
  /** GET /ai/runs/:runId/events with Last-Event-ID. */
  resume: (
    params: ResumeStreamParams,
    handlers: AiStreamHandlers,
  ) => AiStreamHandle
  /** Closes every open handle. Used on sign-out and on background. */
  close: () => void
}

/** One bubble in the conversation: the user's words, or the slot of an assistant message (its parts live in `workspace`). */
export interface AiChatMessage {
  id: string
  role: 'user' | 'assistant'
  text?: string
}
