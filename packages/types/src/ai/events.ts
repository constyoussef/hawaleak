import type { AiUserPart } from './parts'
import type { AiRunPhase } from './run'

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

/** The README envelope. `seq` is 1, 2, 3 ... for real events; a heartbeat has `seq` 0 and no SSE `id:` line. */
export interface AiEvent<TType extends AiEventType, TPayload> {
  id: `${string}:${number}`
  type: TType
  runId: string
  conversationId: string
  seq: number
  at: string // ISO-8601 UTC
  payload: TPayload
}

export type AiToolFailureKind =
  | 'timeout'
  | 'upstream_error'
  | 'invalid_input'
  | 'rate_limited'
  | 'unavailable'
  | 'cancelled'
  | (string & {})

export interface AiRunStartedPayload {
  userMessageId: string
  assistantMessageId: string
  state: 'running'
  startedAt: string
  deadlineAt: string
  locale: 'ar' | 'en'
}

export interface AiAgentThinkingPayload {
  phase: AiRunPhase
  statusKey: string // `ai.status.*`, never free text
  iteration: number
}

export interface AiToolStartedPayload {
  toolExecutionId: string
  tool: string
  statusKey: string
}

export interface AiToolCompletedPayload {
  toolExecutionId: string
  tool: string
  ok: boolean
  durationMs: number
  resultCount: number | null
  failureKind: AiToolFailureKind | null
}

export interface AiMessageDeltaPayload {
  messageId: string
  partId: string
  ordinal: number
  textDelta: string
}

export type AiWorkspaceLayoutMode =
  | 'conversation'
  | 'results'
  | 'map'
  | 'comparison'
  | 'detail'

export interface AiUpsertPartOp {
  op: 'upsert_part'
  part: AiUserPart
}
export interface AiRemovePartOp {
  op: 'remove_part'
  partId: string
}
export interface AiSetLayoutOp {
  op: 'set_layout'
  layout: AiWorkspaceLayoutMode
}
export type AiWorkspaceUpdatedPayload = AiUpsertPartOp | AiRemovePartOp | AiSetLayoutOp

export interface AiApprovalRequiredPayload {
  approvalId: string
  actionType: string
  summaryKey: string
  summaryParams: Record<string, string | number>
  expiresAt: string
}

export type AiRunFailReason =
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

export type AiRunOutcome =
  | 'answered'
  | 'partial_results'
  | 'no_results'
  | 'clarification'
  | 'conversational' // not a search (who are you, hello, thanks, off-topic): a fixed answer with suggestions

export interface AiRunCompletedPayload {
  state: 'completed'
  assistantMessageId: string
  outcome: AiRunOutcome
  toolCalls: number
  durationMs: number
  completedAt: string
}

export interface AiRunFailedPayload {
  state: 'failed' | 'cancelled' | 'interrupted'
  reason: AiRunFailReason
  errorKey: string
  retryable: boolean
  hasPartialParts: boolean
  failedAt: string
}

export type AiHeartbeatPayload = Record<string, never>

export type AiRunStartedEvent = AiEvent<'run.started', AiRunStartedPayload>
export type AiAgentThinkingEvent = AiEvent<
  'agent.thinking',
  AiAgentThinkingPayload
>
export type AiToolStartedEvent = AiEvent<'tool.started', AiToolStartedPayload>
export type AiToolCompletedEvent = AiEvent<
  'tool.completed',
  AiToolCompletedPayload
>
export type AiMessageDeltaEvent = AiEvent<
  'message.delta',
  AiMessageDeltaPayload
>
export type AiWorkspaceUpdatedEvent = AiEvent<
  'workspace.updated',
  AiWorkspaceUpdatedPayload
>
export type AiApprovalRequiredEvent = AiEvent<
  'approval.required',
  AiApprovalRequiredPayload
>
export type AiRunCompletedEvent = AiEvent<
  'run.completed',
  AiRunCompletedPayload
>
export type AiRunFailedEvent = AiEvent<'run.failed', AiRunFailedPayload>
export type AiHeartbeatEvent = AiEvent<'heartbeat', AiHeartbeatPayload>

export type AiStreamEvent =
  | AiRunStartedEvent
  | AiAgentThinkingEvent
  | AiToolStartedEvent
  | AiToolCompletedEvent
  | AiMessageDeltaEvent
  | AiWorkspaceUpdatedEvent
  | AiApprovalRequiredEvent
  | AiRunCompletedEvent
  | AiRunFailedEvent
  | AiHeartbeatEvent

export type AiTerminalEvent = AiRunCompletedEvent | AiRunFailedEvent

export const isAiTerminalEvent = (e: AiStreamEvent): e is AiTerminalEvent =>
  e.type === 'run.completed' || e.type === 'run.failed'
