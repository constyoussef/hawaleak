import { create } from 'zustand'
import { SAMPLE_USER } from '@/lib/ai/mockData'
import {
  createMockStreamClient,
  type MockStreamClient,
} from '@/lib/ai/mockStream'
import { createLiveBackend, type AiBackend } from '@/lib/ai/backend'
import {
  clientErrorFromAxios,
  failureFromError,
  type AiFailure,
} from '@/lib/ai/errors'
import {
  isActiveRun,
  settleFromRun,
  workspaceFromHistory,
} from '@/lib/ai/history'
import { uuid4 } from '@/lib/ai/ids'
import {
  requestDeviceLocation,
  resolveLocationContext,
} from '@/lib/ai/locationContext'
import {
  initialWorkspaceState,
  reduceWorkspace,
} from '@/lib/ai/reduceWorkspace'
import { createSampleBackend } from '@/lib/ai/sampleBackend'
import type {
  AiChatMessage,
  AiClientError,
  AiStreamEvent,
  AiStreamHandle,
  AiStreamHandlers,
  LocationContext,
  StreamEnd,
  WorkspaceState,
} from '@/lib/ai/types'
import { useAreaStore } from '@/store/useAreaStore'
import { useAuthStore } from '@/store/useAuthStore'
import { useLanguageStore } from '@/store/useLanguageStore'

export type { AiChatMessage }

/** `connecting`: a request is on its way. `live`: events are flowing. `reconnecting`: re-attaching by cursor. `lost`: gave up, the user can check again. */
export type AiConnection =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'lost'

export interface SendOptions {
  /** Sample mode only: the user chose "use my location" (a fixed fictional point, never the real GPS). */
  useLocation?: boolean
  /** Send with this location instead of resolving one. */
  location?: LocationContext
  /** The user's words are already on screen (retry, or a location answer): no new bubble, new Idempotency-Key. */
  again?: boolean
  /** The user chose to skip location: send `none`. */
  skipLocation?: boolean
}

/** Why the location gate is open: no device fix and no chosen area. */
export interface AwaitingLocation {
  text: string
  /** `missing`: nothing to search around, the gate card shows. `switch`: the user asked to search another area, no card. */
  reason: 'missing' | 'switch'
  /** `denied`: asked and refused, only the area picker is offered. `blocked`: also point to settings. */
  denied: null | 'denied' | 'blocked'
  /** Set while the area picker is open: the area store's `start` object before it, to tell "chose one" from "came back". */
  picking: { baseline: unknown } | null
}

interface AiWorkspaceState {
  messages: AiChatMessage[]
  workspace: WorkspaceState
  /** The user's choice of list or map for the latest answer; null follows the default. */
  viewOverride: 'list' | 'map' | null
  conversationId: string | null
  connection: AiConnection
  /** From the tap on send to the first event of the run. */
  sending: boolean
  /** A failure outside the stream (HTTP error, offline, gone). A failed run is `workspace.terminal`. */
  failure: AiFailure | null
  awaitingLocation: AwaitingLocation | null
  /** A conversation is being opened from history. */
  loadingHistory: boolean
  /** The device point the last message carried, for the map's user dot. In memory only. */
  userPoint: { lat: number; lng: number } | null
  /** `sample`: the scripted client (dev only). */
  source: 'live' | 'sample'
  setView: (view: 'list' | 'map' | null) => void
  send: (text: string, options?: SendOptions) => void
  cancel: () => void
  /** The same words again, new Idempotency-Key. */
  retry: () => void
  /** Stream gone: ask the server what happened and show it. */
  recover: () => Promise<void>
  openConversation: (id: string) => Promise<void>
  /** Closes the stream without cancelling the run (screen left, app in the background). */
  suspend: () => void
  /** Re-attaches to a run still streaming (screen back, app in the foreground). */
  resumeIfNeeded: () => void
  /** The gate: the user taps "use my location". */
  shareLocation: () => Promise<void>
  /** The user is picking an area (the screen opened /areas): `switch` to search another area, `missing` from the gate. */
  pickingArea: (text: string, reason?: 'missing' | 'switch') => void
  /** The gate: back from the area picker; sends if an area is chosen. */
  continueAfterArea: () => void
  skipLocation: () => void
  setSource: (source: 'live' | 'sample') => void
  reset: () => void
}

const liveBackend: AiBackend = createLiveBackend()
let backend: AiBackend = liveBackend
let sampleBackend: AiBackend = createSampleBackend(createMockStreamClient())
let handle: AiStreamHandle | null = null
let counter = 0
/** Bumped by anything that makes an in-flight async send stale (reset, a new send). */
let epoch = 0
let lastText: string | null = null
let recoveries = 0

/** Tests swap in a scripted client with its own speed. */
export function setAiClientForTests(next: MockStreamClient) {
  backend.stream.close()
  sampleBackend.stream.close()
  sampleBackend = createSampleBackend(next)
  backend = sampleBackend
  useAiWorkspaceStore.setState({ source: 'sample' })
}

/** Tests swap in a real-shaped backend with fakes. */
export function setAiBackendForTests(next: AiBackend) {
  backend.stream.close()
  backend = next
  useAiWorkspaceStore.setState({ source: next.kind })
}

const FICTIONAL_POINT: LocationContext = {
  mode: 'gps',
  lat: SAMPLE_USER.lat,
  lng: SAMPLE_USER.lng,
  accuracyM: 30,
  capturedAt: new Date(0).toISOString(),
}

const locale = (): 'ar' | 'en' =>
  useLanguageStore.getState().language === 'en' ? 'en' : 'ar'

const fresh = () => ({
  messages: [] as AiChatMessage[],
  workspace: initialWorkspaceState,
  viewOverride: null,
  conversationId: null,
  connection: 'idle' as AiConnection,
  sending: false,
  failure: null as AiFailure | null,
  awaitingLocation: null as AwaitingLocation | null,
  loadingHistory: false,
  userPoint: null as { lat: number; lng: number } | null,
})

export const useAiWorkspaceStore = create<AiWorkspaceState>()((set, get) => {
  const failWith = (error: AiClientError) =>
    set({
      failure: failureFromError(error),
      sending: false,
      connection: 'idle',
    })

  /** The handlers of one stream: events go through the one reducer. */
  const handlersFor = (
    myEpoch: number,
    again: () => boolean,
  ): AiStreamHandlers => ({
    onEvent: (event: AiStreamEvent) => {
      if (myEpoch !== epoch) return
      set((s) => ({
        workspace: reduceWorkspace(s.workspace, event),
        conversationId: s.conversationId ?? event.conversationId,
        sending: false,
        connection: 'live',
        messages:
          event.type === 'run.started' &&
          !s.messages.some((m) => m.id === event.payload.assistantMessageId)
            ? [
                ...s.messages,
                { id: event.payload.assistantMessageId, role: 'assistant' },
              ]
            : s.messages,
      }))
    },
    onConnection: (state) => {
      if (myEpoch !== epoch) return
      set({ connection: state })
    },
    onEnd: (end: StreamEnd) => {
      if (myEpoch !== epoch) return
      handle = null
      switch (end.kind) {
        case 'terminal':
          recoveries = 0
          set({ connection: 'idle', sending: false })
          return
        case 'aborted':
          return
        case 'cursor_expired':
          void get().recover()
          return
        case 'lost':
          set({ connection: 'lost', sending: false })
          return
        case 'error': {
          const { error } = end
          // A new key for the same words: one automatic retry (the first key met a different body).
          if (error.code === 'AI_IDEMPOTENCY_CONFLICT' && lastText && again()) return
          if (error.code === 'AI_RUN_ACTIVE' && get().conversationId) {
            failWith(error)
            void get().openConversation(get().conversationId!)
            return
          }
          if (error.code === 'AI_LOCATION_INVALID' && lastText) {
            set({ awaitingLocation: { text: lastText, reason: 'missing', denied: null, picking: null } })
          }
          failWith(error)
          return
        }
      }
    },
  })

  /** Opens the stream for one send. */
  const startRun = (
    myEpoch: number,
    conversationId: string,
    text: string,
    location: LocationContext,
    idempotencyKey: string,
    again: () => boolean,
  ) => {
    set({ conversationId, connection: 'connecting' })
    handle = backend.stream.open(
      { conversationId, text, idempotencyKey, location, locale: locale() },
      handlersFor(myEpoch, again),
    )
  }

  /** Attaches to a run that is already going on. */
  const attach = (runId: string, afterSeq: number | null) => {
    const myEpoch = epoch
    handle?.close()
    set({ connection: 'connecting' })
    handle = backend.stream.resume(
      { runId, afterSeq },
      handlersFor(myEpoch, () => false),
    )
  }

  async function sendLive(
    text: string,
    options: SendOptions,
    automaticRetry = false,
  ) {
    const myEpoch = ++epoch
    lastText = text
    // One automatic retry with a new key, never a loop.
    const again = () => {
      if (myEpoch !== epoch || automaticRetry) return false
      void sendLive(
        text,
        { ...options, again: true, location: undefined },
        true,
      )
      return true
    }
    let location =
      options.location ??
      (options.skipLocation ? ({ mode: 'none' } as LocationContext) : null)
    if (!location) location = await resolveLocationContext()
    if (myEpoch !== epoch) return
    if (!location) {
      set({
        sending: false,
        awaitingLocation: {
          text,
          reason: 'missing',
          denied: get().awaitingLocation?.denied ?? null,
          picking: null,
        },
      })
      return
    }
    if (location.mode === 'gps')
      set({ userPoint: { lat: location.lat, lng: location.lng } })
    let conversationId = get().conversationId
    if (!conversationId) {
      try {
        conversationId = (await backend.createConversation()).id
      } catch (err) {
        if (myEpoch !== epoch) return
        failWith(clientErrorFromAxios(err))
        return
      }
      if (myEpoch !== epoch) return
    }
    startRun(myEpoch, conversationId, text, location, uuid4(), again)
  }

  return {
    ...fresh(),
    source: 'live',
    setView: (viewOverride) => set({ viewOverride }),

    send: (raw, options = {}) => {
      const text = raw.trim()
      const s = get()
      if (!text || s.workspace.status === 'streaming' || s.sending) return

      if (backend.kind === 'sample') {
        // The scripted client: synchronous, fictional, no sign-in.
        counter += 1
        lastText = text
        set((st) => ({
          messages: options.again
            ? st.messages
            : [...st.messages, { id: `user-${counter}`, role: 'user', text }],
        }))
        const myEpoch = ++epoch
        set({ conversationId: 'sample-conversation', userPoint: options.useLocation ? { lat: SAMPLE_USER.lat, lng: SAMPLE_USER.lng } : null })
        handle = backend.stream.open(
          {
            conversationId: 'sample-conversation',
            text,
            idempotencyKey: `key-${counter}`,
            location: options.useLocation ? FICTIONAL_POINT : { mode: 'none' },
            locale: 'ar',
          },
          handlersFor(myEpoch, () => false),
        )
        return
      }

      // No AI call while signed out: the screen sends the person to sign in first.
      if (!useAuthStore.getState().token) {
        set({
          failure: {
            errorKey: 'ai.error.signIn',
            retryable: false,
            signIn: true,
          },
        })
        return
      }
      counter += 1
      set((st) => ({
        messages: options.again
          ? st.messages
          : [
              ...st.messages,
              { id: `user-${Date.now()}-${counter}`, role: 'user', text },
            ],
        sending: true,
        failure: null,
        awaitingLocation: null,
      }))
      void sendLive(text, options)
    },

    cancel: () => {
      const { workspace, connection } = get()
      if (!workspace.runId || workspace.status !== 'streaming') return
      const runId = workspace.runId
      void backend.cancelRun(runId).then(
        () => {
          // The stream stays open and ends the run with `run.failed` (cancelled). Without a stream, ask the server.
          if (
            backend.kind === 'live' &&
            (connection === 'lost' || connection === 'idle')
          )
            setTimeout(() => void get().recover(), 1000)
        },
        () => undefined,
      )
    },

    retry: () => {
      if (lastText) get().send(lastText, { again: true })
    },

    recover: async () => {
      const conversationId = get().conversationId
      const myEpoch = epoch
      if (!conversationId || backend.kind !== 'live') return
      set({ connection: 'connecting', failure: null })
      try {
        const runId = get().workspace.runId
        const run = runId ? await backend.getRun(runId).catch(() => null) : null
        const detail = await backend.getConversation(conversationId)
        if (myEpoch !== epoch) return
        const { workspace, chat } = workspaceFromHistory(
          conversationId,
          detail.messages,
        )
        if (run && isActiveRun(run)) {
          recoveries += 1
          if (recoveries > 3) {
            set({
              workspace: { ...workspace, runId: run.id, status: 'streaming' },
              messages: chat,
              connection: 'lost',
            })
            return
          }
          set({
            workspace: { ...workspace, runId: run.id, status: 'streaming' },
            messages: chat,
          })
          attach(run.id, null)
          return
        }
        recoveries = 0
        set({
          workspace: run ? settleFromRun(workspace, run) : workspace,
          messages: chat,
          connection: 'idle',
          sending: false,
        })
      } catch (err) {
        if (myEpoch !== epoch) return
        set({
          connection: 'lost',
          failure: failureFromError(clientErrorFromAxios(err)),
        })
      }
    },

    openConversation: async (id) => {
      handle?.close()
      handle = null
      backend.stream.close()
      const myEpoch = ++epoch
      lastText = null
      recoveries = 0
      set({ ...fresh(), conversationId: id, loadingHistory: true })
      try {
        const detail = await backend.getConversation(id)
        if (myEpoch !== epoch) return
        const { workspace, chat } = workspaceFromHistory(id, detail.messages)
        const last = detail.messages[detail.messages.length - 1]
        const runId =
          [...detail.messages].reverse().find((m) => m.runId)?.runId ?? null
        const unfinished =
          !!last && (last.role === 'user' || last.status !== 'complete')
        const lastUser = [...chat].reverse().find((m) => m.role === 'user')
        lastText = lastUser?.text ?? null
        set({ workspace, messages: chat, loadingHistory: false })
        if (runId && unfinished) {
          const run = await backend.getRun(runId).catch(() => null)
          if (myEpoch !== epoch || !run) return
          if (isActiveRun(run)) {
            set({
              workspace: { ...workspace, runId: run.id, status: 'streaming' },
            })
            attach(run.id, null)
          } else {
            set({ workspace: settleFromRun(workspace, run) })
          }
        }
      } catch (err) {
        if (myEpoch !== epoch) return
        set({
          loadingHistory: false,
          failure: failureFromError(clientErrorFromAxios(err)),
        })
      }
    },

    suspend: () => {
      if (backend.kind !== 'live') return
      if (handle) {
        handle.close()
        handle = null
        set({ connection: 'idle' })
      }
    },

    resumeIfNeeded: () => {
      const { workspace } = get()
      if (backend.kind !== 'live' || handle) return
      if (workspace.status === 'streaming' && workspace.runId)
        attach(workspace.runId, workspace.lastSeq)
    },

    shareLocation: async () => {
      const gate = get().awaitingLocation
      const text = gate?.text ?? lastText
      if (!text) return
      const result = await requestDeviceLocation()
      if (result.ok) get().send(text, { again: true, location: result.context })
      else
        set({
          awaitingLocation: {
            text,
            reason: 'missing',
            denied: result.blocked ? 'blocked' : 'denied',
            picking: null,
          },
        })
    },

    pickingArea: (text, reason = 'missing') =>
      set({
        awaitingLocation: {
          text,
          reason,
          denied: get().awaitingLocation?.denied ?? null,
          picking: { baseline: useAreaStore.getState().start },
        },
      }),

    continueAfterArea: () => {
      const gate = get().awaitingLocation
      if (!gate?.picking) return
      const { start, slug } = useAreaStore.getState()
      if (!slug || start === gate.picking.baseline) {
        // Came back without choosing: a "switch" leaves no trace, the gate card stays.
        set({ awaitingLocation: gate.reason === 'switch' ? null : { ...gate, picking: null } })
        return
      }
      get().send(gate.text, { again: true, location: { mode: 'area', areaSlug: slug } })
    },

    skipLocation: () => {
      const gate = get().awaitingLocation
      if (gate) get().send(gate.text, { again: true, skipLocation: true })
    },

    setSource: (source) => {
      get().reset()
      backend.stream.close()
      backend = source === 'sample' ? sampleBackend : liveBackend
      set({ source })
    },

    reset: () => {
      epoch += 1
      handle?.close()
      handle = null
      backend.stream.close()
      lastText = null
      recoveries = 0
      set(fresh())
    },
  }
})

// Signing out ends the conversation on screen and closes the stream (spec section 8).
useAuthStore.subscribe((state, prev) => {
  if (prev.token && !state.token) useAiWorkspaceStore.getState().reset()
})
