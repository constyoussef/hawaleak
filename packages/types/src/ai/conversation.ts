import type { AiUserPart } from './parts'

export type AiConversationStatus = 'active' | 'archived'
export type AiTitleSource = 'auto' | 'user' | 'model'

export interface AiConversation {
  id: string
  title: string | null
  titleSource: AiTitleSource
  status: AiConversationStatus
  createdAt: string // ISO-8601 UTC
  updatedAt: string
  lastMessageAt: string | null
  messageCount: number
}

/** A part as history returns it (only `visibility = 'user'` parts ever reach the app). */
export type AiMessagePart = AiUserPart

export interface AiMessage {
  id: string
  seq: number
  role: 'user' | 'assistant'
  status: 'complete' | 'partial' | 'failed'
  runId: string | null
  createdAt: string
  parts: AiMessagePart[]
}

export interface AiConversationDetail {
  conversation: AiConversation
  messages: AiMessage[] // oldest first within the page
  hasMoreBefore: boolean
}

/** `GET /ai/conversations` answers `{ data: AiConversation[], nextCursor }`. */
export interface AiConversationPage {
  items: AiConversation[]
  nextCursor: string | null
}

export interface AiUpdateConversationBody {
  title?: string | null
  status?: AiConversationStatus | null
}

export interface AiListConversationsQuery {
  cursor?: string
  limit?: number
  status?: AiConversationStatus
}

export interface AiConversationHistoryQuery {
  beforeMessageId?: string
  limit?: number
}
