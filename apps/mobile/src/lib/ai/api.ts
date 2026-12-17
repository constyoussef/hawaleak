import type {
  AiConversation,
  AiConversationDetail,
  AiRunStatus,
  AiUpdateConversationBody,
} from '@hawaleak/types'
import { api } from '@/lib/api'

/**
 * The non-stream AI routes (nestjs-api-specification.md section 5), through
 * the app's one axios client: bearer token, version header and the 401
 * refresh come with it. Success bodies are `{ data }`; the list is
 * `{ data: [...], nextCursor }`.
 */

export interface ConversationList {
  items: AiConversation[]
  nextCursor: string | null
}

export async function createConversation(): Promise<AiConversation> {
  const res = await api.post<{ data: AiConversation }>('/ai/conversations')
  return res.data.data
}

export async function listConversations(
  query: {
    cursor?: string | null
    limit?: number
    status?: 'active' | 'archived'
  } = {},
): Promise<ConversationList> {
  const res = await api.get<{
    data: AiConversation[]
    nextCursor: string | null
  }>('/ai/conversations', {
    params: {
      cursor: query.cursor ?? undefined,
      limit: query.limit,
      status: query.status,
    },
  })
  return { items: res.data.data, nextCursor: res.data.nextCursor ?? null }
}

export async function getConversation(
  id: string,
  query: { beforeMessageId?: string; limit?: number } = {},
): Promise<AiConversationDetail> {
  const res = await api.get<{ data: AiConversationDetail }>(
    `/ai/conversations/${id}`,
    { params: query },
  )
  return res.data.data
}

export async function updateConversation(
  id: string,
  body: AiUpdateConversationBody,
): Promise<AiConversation> {
  const res = await api.patch<{ data: AiConversation }>(
    `/ai/conversations/${id}`,
    body,
  )
  return res.data.data
}

/** 404 is "already gone": the app treats it as done (spec section 5). */
export async function deleteConversation(id: string): Promise<void> {
  try {
    await api.delete(`/ai/conversations/${id}`)
  } catch (err) {
    if ((err as { response?: { status?: number } })?.response?.status === 404)
      return
    throw err
  }
}

export async function deleteAllConversations(): Promise<void> {
  await api.delete('/ai/conversations')
}

export async function getRun(runId: string): Promise<AiRunStatus> {
  const res = await api.get<{ data: AiRunStatus }>(`/ai/runs/${runId}`)
  return res.data.data
}

/** 202; a run that already ended is 409 AI_RUN_NOT_CANCELLABLE, which the caller ignores. */
export async function cancelRun(runId: string): Promise<void> {
  try {
    await api.post(`/ai/runs/${runId}/cancel`)
  } catch (err) {
    if ((err as { response?: { status?: number } })?.response?.status === 409)
      return
    throw err
  }
}
