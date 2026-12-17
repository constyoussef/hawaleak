import type { AiLocationContext } from './location'

export interface AiClientContext {
  locale: 'ar' | 'en'
  /** `<native>+<js build>`, the X-App-Version format. */
  appVersion: string
}

/** Body of `POST /ai/conversations/:conversationId/messages` (header `Idempotency-Key` is required). */
export interface AiSendMessageBody {
  text: string
  location?: AiLocationContext
  clientContext?: AiClientContext
}

/** Body NestJS sends to FastAPI `POST /v1/conversations/{id}/runs`. */
export interface AiRunRequest {
  runId: string
  text: string
  location: AiLocationContext
  clientContext: AiClientContext
  toolToken: string
  toolTokenExp: number
  clientMessageId?: string | null
}

export interface AiCreateConversationBody {
  title?: string | null
}

export interface AiErrorBody {
  statusCode: number
  message: string
  error: string
  code: string
}

/** Every `code` the public `/ai/*` routes can answer (README error codes). */
export type AiErrorCode =
  | 'AI_AUDIENCE_NOT_ALLOWED'
  | 'AI_CONVERSATION_NOT_FOUND'
  | 'AI_RUN_NOT_FOUND'
  | 'AI_RUN_ACTIVE'
  | 'AI_TOO_MANY_ACTIVE_RUNS'
  | 'AI_RATE_LIMITED'
  | 'AI_BUDGET_EXCEEDED'
  | 'AI_IDEMPOTENCY_CONFLICT'
  | 'AI_RUN_NOT_CANCELLABLE'
  | 'AI_UNAVAILABLE'
  | 'AI_CURSOR_EXPIRED'
  | 'AI_CURSOR_INVALID'
  | 'AI_LOCATION_INVALID'
  | 'AI_IDEMPOTENCY_KEY_INVALID'
  | 'AI_NOT_IMPLEMENTED'
