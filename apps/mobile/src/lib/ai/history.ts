import type { AiMessage, AiRunStatus } from '@hawaleak/types'
import { failureForReason } from './errors'
import { initialWorkspaceState, reduceWorkspace } from './reduceWorkspace'
import type {
  AiChatMessage,
  AiStreamEvent,
  RunCompletedPayload,
  RunFailedPayload,
  WorkspaceState,
} from './types'

const textOf = (message: AiMessage): string =>
  message.parts
    .map((p) => (p.type === 'text' ? p.payload.text : ''))
    .filter(Boolean)
    .join('\n')

/**
 * History uses the same reducer as the live stream (streaming-protocol.md
 * section 12): every stored part becomes a synthetic `upsert_part`. Messages
 * come oldest first. The result has `status: 'idle'` and `lastSeq: 0`.
 */
export function workspaceFromHistory(
  conversationId: string,
  messages: ReadonlyArray<AiMessage>,
): { workspace: WorkspaceState; chat: AiChatMessage[] } {
  let workspace: WorkspaceState = { ...initialWorkspaceState, conversationId }
  const chat: AiChatMessage[] = []
  let seq = 0
  for (const message of messages) {
    if (message.role === 'user') {
      chat.push({ id: message.id, role: 'user', text: textOf(message) })
      continue
    }
    chat.push({ id: message.id, role: 'assistant' })
    for (const part of message.parts) {
      seq += 1
      const event: AiStreamEvent = {
        id: `history:${seq}`,
        type: 'workspace.updated',
        runId: 'history',
        conversationId,
        seq,
        at: message.createdAt,
        payload: { op: 'upsert_part', part },
      }
      workspace = reduceWorkspace(workspace, event)
    }
  }
  return { workspace: { ...workspace, lastSeq: 0 }, chat }
}

/** True while the server may still be working on the run. */
export const isActiveRun = (run: Pick<AiRunStatus, 'state'>) =>
  run.state === 'queued' ||
  run.state === 'running' ||
  run.state === 'awaiting_approval'

/**
 * Recovery after 410 or a lost stream: the run is over on the server, the
 * parts are already in the workspace (from history), so only the end state
 * is set, from the run status.
 */
export function settleFromRun(
  workspace: WorkspaceState,
  run: AiRunStatus,
): WorkspaceState {
  const finishedAt = run.finishedAt ?? new Date().toISOString()
  if (run.state === 'completed') {
    const terminal: RunCompletedPayload = {
      state: 'completed',
      assistantMessageId: run.assistantMessageId ?? '',
      outcome: 'answered',
      toolCalls: run.usage.toolCalls,
      durationMs: 0,
      completedAt: finishedAt,
    }
    return {
      ...workspace,
      runId: run.id,
      status: 'completed',
      terminal,
      statusKey: null,
    }
  }
  if (
    run.state === 'failed' ||
    run.state === 'cancelled' ||
    run.state === 'interrupted'
  ) {
    const { key, retryable } = failureForReason(run.failureReason ?? run.state)
    const terminal: RunFailedPayload = {
      state: run.state,
      reason: (run.failureReason ?? run.state) as RunFailedPayload['reason'],
      errorKey: key,
      retryable,
      hasPartialParts: workspace.order.length > 0,
      failedAt: finishedAt,
    }
    return {
      ...workspace,
      runId: run.id,
      status: run.state,
      terminal,
      statusKey: null,
    }
  }
  return workspace
}
