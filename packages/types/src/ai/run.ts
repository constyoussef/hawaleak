export type AiRunState =
  | 'queued'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted'

export type AiRunPhase =
  | 'understanding'
  | 'retrieving_context'
  | 'planning'
  | 'executing_tools'
  | 'evaluating'
  | 'responding'

export interface AiRunUsage {
  planningIterations: number
  toolCalls: number
  inputTokens: number
  outputTokens: number
}

/** Cost (`cost_micros`) is never part of the public status: the app never sees money. */
export interface AiRunStatus {
  id: string
  conversationId: string
  state: AiRunState
  phase: AiRunPhase | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  deadlineAt: string
  failureReason: string | null
  userMessageId: string
  assistantMessageId: string | null
  lastEventSeq: number
  usage: AiRunUsage
}
