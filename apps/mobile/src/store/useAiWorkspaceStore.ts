import { create } from 'zustand'
import { SAMPLE_USER } from '@/lib/ai/mockData'
import {
  createMockStreamClient,
  type MockStreamClient,
} from '@/lib/ai/mockStream'
import {
  initialWorkspaceState,
  reduceWorkspace,
} from '@/lib/ai/reduceWorkspace'
import type {
  AiStreamEvent,
  AiStreamHandle,
  LocationContext,
  WorkspaceState,
} from '@/lib/ai/types'

/** One bubble in the conversation: the user's words, or the slot of an assistant message (its parts live in `workspace`). */
export interface AiChatMessage {
  id: string
  role: 'user' | 'assistant'
  text?: string
}

export interface SendOptions {
  /** Prototype: the user chose "use my location" (a fixed fictional point, never the real GPS). */
  useLocation?: boolean
}

interface AiWorkspaceState {
  messages: AiChatMessage[]
  workspace: WorkspaceState
  /** The user's choice of list or map for the latest answer; null follows the default. */
  viewOverride: 'list' | 'map' | null
  setView: (view: 'list' | 'map' | null) => void
  send: (text: string, options?: SendOptions) => void
  cancel: () => void
  reset: () => void
}

/** Dev prototype: the scripted client. The real one replaces it in Phase 5. */
let client: MockStreamClient = createMockStreamClient()
let handle: AiStreamHandle | null = null
let counter = 0

/** Tests swap in a client with its own speed. */
export function setAiClientForTests(next: MockStreamClient) {
  client.close()
  client = next
}

const FICTIONAL_POINT: LocationContext = {
  mode: 'gps',
  lat: SAMPLE_USER.lat,
  lng: SAMPLE_USER.lng,
  accuracyM: 30,
  capturedAt: new Date(0).toISOString(),
}

export const useAiWorkspaceStore = create<AiWorkspaceState>()((set, get) => ({
  messages: [],
  workspace: initialWorkspaceState,
  viewOverride: null,
  setView: (viewOverride) => set({ viewOverride }),

  send: (text, options) => {
    const trimmed = text.trim()
    if (!trimmed || get().workspace.status === 'streaming') return
    counter += 1
    const userId = `user-${counter}`
    set((s) => ({
      messages: [...s.messages, { id: userId, role: 'user', text: trimmed }],
    }))
    handle = client.open(
      {
        conversationId: 'sample-conversation',
        text: trimmed,
        idempotencyKey: `key-${counter}`,
        location: options?.useLocation ? FICTIONAL_POINT : { mode: 'none' },
        locale: 'ar',
      },
      {
        onEvent: (event: AiStreamEvent) =>
          set((s) => ({
            workspace: reduceWorkspace(s.workspace, event),
            messages:
              event.type === 'run.started'
                ? [
                    ...s.messages,
                    { id: event.payload.assistantMessageId, role: 'assistant' },
                  ]
                : s.messages,
          })),
        onEnd: () => {
          handle = null
        },
      },
    )
  },

  cancel: () => {
    const { runId, status } = get().workspace
    if (runId && status === 'streaming') client.cancel(runId)
  },

  reset: () => {
    handle?.close()
    handle = null
    client.close()
    set({ messages: [], workspace: initialWorkspaceState, viewOverride: null })
  },
}))
