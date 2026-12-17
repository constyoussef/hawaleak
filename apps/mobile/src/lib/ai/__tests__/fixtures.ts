import type { AiConversation, AiConversationDetail, AiRunStatus } from '@hawaleak/types'
import type { AiBackend } from '@/lib/ai/backend'
import { withTraceLabels } from '@/lib/ai/traceLabels'
import type {
  AiStreamEvent,
  AiStreamHandlers,
  OpenStreamParams,
  ResumeStreamParams,
  StreamEnd,
} from '@/lib/ai/types'

/** Shared by the store and screen tests: real-shaped events and a backend whose stream the test drives by hand. */
export const RUN = 'run-1'
export const CONV = 'conv-1'
export const at = '2026-12-17T10:00:00.000Z'
export const GPS = { mode: 'gps', lat: 30.72, lng: 31.79, accuracyM: 20, capturedAt: at } as const
export const AREA = { mode: 'area', areaSlug: 'faqous' } as const

export const conversation: AiConversation = {
  id: CONV,
  title: null,
  titleSource: 'auto',
  status: 'active',
  createdAt: at,
  updatedAt: at,
  lastMessageAt: null,
  messageCount: 0,
}

let seq = 0
export const resetSeq = (n = 0) => {
  seq = n
}
export const ev = (type: string, payload: object, n?: number) =>
  ({ id: `${RUN}:${n ?? ++seq}`, type, runId: RUN, conversationId: CONV, seq: n ?? seq, at, payload }) as unknown as AiStreamEvent
export const started = () =>
  ev('run.started', {
    userMessageId: 'u1',
    assistantMessageId: 'a1',
    state: 'running',
    startedAt: at,
    deadlineAt: at,
    locale: 'ar',
  })
export const textPart = (id: string, text: string) =>
  ev('workspace.updated', {
    op: 'upsert_part',
    part: { partId: id, messageId: 'a1', ordinal: 0, type: 'text', schemaVersion: 1, payload: { text }, createdAt: at },
  })
export const cardsPart = (n?: number) =>
  ev(
    'workspace.updated',
    {
      op: 'upsert_part',
      part: {
        partId: 'cards-1',
        messageId: 'a1',
        ordinal: 1,
        type: 'place_cards',
        schemaVersion: 1,
        createdAt: at,
        payload: {
          headingKey: null,
          searchedRadiusKm: 3,
          items: [
            {
              placeId: 'p1', name: 'Pharmacy', nameAr: null, categorySlug: 'pharmacy', lat: 1, lng: 1, distanceKm: 1,
              distanceKind: 'straight_line', openNow: true, closesAt: null, opensAt: null, phone: null, whatsapp: null,
              matchReason: 'category', matchedOffering: null, availability: 'unknown', availabilityCheckedAt: null, confidence: 'high',
            },
          ],
        },
      },
    },
    n,
  )
export const completed = () =>
  ev('run.completed', { state: 'completed', assistantMessageId: 'a1', outcome: 'answered', toolCalls: 0, durationMs: 1, completedAt: at })

export function fakeBackend() {
  const opened: OpenStreamParams[] = []
  const resumed: ResumeStreamParams[] = []
  const closes = jest.fn()
  let handlers: AiStreamHandlers | null = null
  const backend: AiBackend & {
    opened: OpenStreamParams[]
    resumed: ResumeStreamParams[]
    emit: (e: AiStreamEvent) => void
    end: (e: StreamEnd) => void
  } = {
    kind: 'live',
    opened,
    resumed,
    stream: {
      open: (p, h) => {
        opened.push(p)
        handlers = h
        return { close: closes }
      },
      resume: (p, h) => {
        resumed.push(p)
        handlers = h
        return { close: closes }
      },
      close: jest.fn(),
    },
    createConversation: jest.fn(async () => conversation),
    getConversation: jest.fn(async (): Promise<AiConversationDetail> => ({ conversation, messages: [], hasMoreBefore: false })),
    getRun: jest.fn(async (): Promise<AiRunStatus> => {
      throw new Error('no run')
    }),
    cancelRun: jest.fn(async () => undefined),
    emit: (e) => handlers?.onEvent(withTraceLabels(e)), // the real stream client adds the trace wording
    end: (e) => handlers?.onEnd(e),
  }
  return backend
}

