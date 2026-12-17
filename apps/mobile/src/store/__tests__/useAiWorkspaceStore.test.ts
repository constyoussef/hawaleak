import { act } from '@testing-library/react-native'
import type {
  AiConversationDetail,
  AiMessage,
  AiRunStatus,
} from '@hawaleak/types'
import {
  AREA,
  CONV,
  GPS,
  RUN,
  at,
  cardsPart,
  completed,
  conversation,
  ev,
  fakeBackend,
  resetSeq,
  started,
} from '@/lib/ai/__tests__/fixtures'
import {
  setAiBackendForTests,
  useAiWorkspaceStore,
} from '../useAiWorkspaceStore'
import { useAreaStore } from '../useAreaStore'
import { useAuthStore } from '../useAuthStore'

const mockResolve = jest.fn()
const mockRequest = jest.fn()
jest.mock('@/lib/ai/locationContext', () => ({
  resolveLocationContext: () => mockResolve(),
  requestDeviceLocation: () => mockRequest(),
}))

const flush = () =>
  act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const store = () => useAiWorkspaceStore.getState()

let backend: ReturnType<typeof fakeBackend>
beforeEach(() => {
  resetSeq()
  backend = fakeBackend()
  setAiBackendForTests(backend)
  useAiWorkspaceStore.getState().reset()
  useAuthStore.setState({ token: 'token', hydrated: true })
  useAreaStore.setState({ slug: null, start: null })
  mockResolve.mockReset().mockResolvedValue(GPS)
  mockRequest.mockReset()
})

describe('send (live)', () => {
  it('makes no AI call while signed out', async () => {
    useAuthStore.setState({ token: null })
    act(() => store().send('hello'))
    await flush()
    expect(backend.createConversation).not.toHaveBeenCalled()
    expect(backend.opened).toHaveLength(0)
    expect(mockResolve).not.toHaveBeenCalled()
    expect(store().messages).toHaveLength(0)
    expect(store().failure).toMatchObject({ signIn: true })
  })

  it('creates the conversation once, sends the device location, and a new Idempotency-Key per send', async () => {
    act(() => store().send('  بنادول  '))
    expect(store().messages).toEqual([
      expect.objectContaining({ role: 'user', text: 'بنادول' }),
    ])
    expect(store().sending).toBe(true)
    await flush()
    expect(backend.createConversation).toHaveBeenCalledTimes(1)
    expect(backend.opened[0]).toMatchObject({
      conversationId: CONV,
      text: 'بنادول',
      location: GPS,
      locale: 'ar',
    })
    expect(backend.opened[0]!.idempotencyKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )

    act(() => {
      backend.emit(started())
      backend.emit(completed())
      backend.end({ kind: 'terminal', event: completed() as never })
    })
    expect(store().workspace.status).toBe('completed')
    expect(store().sending).toBe(false)
    expect(store().userPoint).toEqual({ lat: 30.72, lng: 31.79 })

    act(() => store().send('another'))
    await flush()
    expect(backend.createConversation).toHaveBeenCalledTimes(1)
    expect(backend.opened[1]!.idempotencyKey).not.toBe(
      backend.opened[0]!.idempotencyKey,
    )
  })

  it('ignores a send while a run is streaming', async () => {
    act(() => store().send('one'))
    await flush()
    act(() => backend.emit(started()))
    act(() => store().send('two'))
    await flush()
    expect(backend.opened).toHaveLength(1)
  })

  it('shows the pre-stream error by key and keeps the words for a retry with a new key', async () => {
    act(() => store().send('one'))
    await flush()
    act(() =>
      backend.end({
        kind: 'error',
        error: { status: 429, code: 'AI_RATE_LIMITED', retryAfterS: 12 },
      }),
    )
    expect(store().failure).toMatchObject({
      errorKey: 'ai.error.rateLimited',
      retryAfterS: 12,
    })
    expect(store().sending).toBe(false)

    act(() => store().retry())
    await flush()
    expect(backend.opened).toHaveLength(2)
    expect(backend.opened[1]!.text).toBe('one')
    expect(backend.opened[1]!.idempotencyKey).not.toBe(
      backend.opened[0]!.idempotencyKey,
    )
    expect(store().messages.filter((m) => m.role === 'user')).toHaveLength(1) // no second bubble
    expect(store().failure).toBeNull()
  })

  it('retries once with a new key on an idempotency conflict, never in a loop', async () => {
    act(() => store().send('one'))
    await flush()
    act(() =>
      backend.end({
        kind: 'error',
        error: {
          status: 409,
          code: 'AI_IDEMPOTENCY_CONFLICT',
          retryAfterS: null,
        },
      }),
    )
    await flush()
    expect(backend.opened).toHaveLength(2)
    act(() =>
      backend.end({
        kind: 'error',
        error: {
          status: 409,
          code: 'AI_IDEMPOTENCY_CONFLICT',
          retryAfterS: null,
        },
      }),
    )
    await flush()
    expect(backend.opened).toHaveLength(2)
    expect(store().failure?.errorKey).toBe('ai.error.generic')
  })
})

describe('location', () => {
  it('uses the chosen area when there is no device fix', async () => {
    mockResolve.mockResolvedValue(AREA)
    act(() => store().send('x'))
    await flush()
    expect(backend.opened[0]!.location).toEqual(AREA)
  })

  it('with no fix and no area it holds the words and shows the gate; nothing is sent', async () => {
    mockResolve.mockResolvedValue(null)
    act(() => store().send('x'))
    await flush()
    expect(backend.opened).toHaveLength(0)
    expect(backend.createConversation).not.toHaveBeenCalled()
    expect(store().awaitingLocation).toMatchObject({
      text: 'x',
      reason: 'missing',
    })
    expect(store().sending).toBe(false)
  })

  it('"use my location" denied keeps the gate and says why; granted sends the same words with the fix', async () => {
    mockResolve.mockResolvedValue(null)
    act(() => store().send('x'))
    await flush()
    mockRequest.mockResolvedValueOnce({ ok: false, blocked: true })
    await act(async () => store().shareLocation())
    expect(store().awaitingLocation).toMatchObject({ denied: 'blocked' })
    expect(backend.opened).toHaveLength(0)

    mockRequest.mockResolvedValueOnce({ ok: true, context: GPS })
    await act(async () => store().shareLocation())
    await flush()
    expect(backend.opened[0]).toMatchObject({ text: 'x', location: GPS })
    expect(store().messages.filter((m) => m.role === 'user')).toHaveLength(1)
  })

  it('picking an area sends the words with that area; coming back without one keeps the gate', async () => {
    mockResolve.mockResolvedValue(null)
    act(() => store().send('x'))
    await flush()
    act(() => store().pickingArea('x'))
    act(() => store().continueAfterArea()) // came back, nothing chosen
    expect(store().awaitingLocation).toMatchObject({
      reason: 'missing',
      picking: null,
    })
    expect(backend.opened).toHaveLength(0)

    act(() => store().pickingArea('x'))
    act(() => useAreaStore.getState().choose('faqous'))
    act(() => store().continueAfterArea())
    await flush()
    expect(backend.opened[0]).toMatchObject({ text: 'x', location: AREA })
  })

  it('skipping sends `none`', async () => {
    mockResolve.mockResolvedValue(null)
    act(() => store().send('x'))
    await flush()
    act(() => store().skipLocation())
    await flush()
    expect(backend.opened[0]!.location).toEqual({ mode: 'none' })
  })

  it('a 400 AI_LOCATION_INVALID asks for an area instead of failing silently', async () => {
    act(() => store().send('x'))
    await flush()
    act(() =>
      backend.end({
        kind: 'error',
        error: { status: 400, code: 'AI_LOCATION_INVALID', retryAfterS: null },
      }),
    )
    expect(store().awaitingLocation).toMatchObject({
      text: 'x',
      reason: 'missing',
    })
    expect(store().failure?.errorKey).toBe('ai.error.locationInvalid')
  })
})

describe('cancel', () => {
  it('asks the server to cancel and leaves the stream open until the terminal event', async () => {
    act(() => store().send('x'))
    await flush()
    act(() => backend.emit(started()))
    act(() => store().cancel())
    await flush()
    expect(backend.cancelRun).toHaveBeenCalledWith(RUN)
    expect(store().workspace.status).toBe('streaming')
    const failed = ev('run.failed', {
      state: 'cancelled',
      reason: 'cancelled',
      errorKey: 'ai.error.cancelled',
      retryable: false,
      hasPartialParts: false,
      failedAt: at,
    })
    act(() => {
      backend.emit(failed)
      backend.end({ kind: 'terminal', event: failed as never })
    })
    expect(store().workspace.status).toBe('cancelled')
  })

  it('does nothing when no run is streaming', async () => {
    act(() => store().cancel())
    expect(backend.cancelRun).not.toHaveBeenCalled()
  })
})

describe('resume and recovery', () => {
  it('a replayed run.started and cards never duplicate the assistant message or the cards', async () => {
    act(() => store().send('x'))
    await flush()
    act(() => {
      backend.emit(started())
      backend.emit(cardsPart())
    })
    // the stream re-attached from the start and replays everything
    resetSeq()
    act(() => {
      backend.emit(started())
      backend.emit(cardsPart(2))
    })
    expect(store().messages.filter((m) => m.role === 'assistant')).toHaveLength(
      1,
    )
    expect(Object.keys(store().workspace.parts)).toEqual(['cards-1'])
    expect(store().workspace.order).toEqual(['cards-1'])
  })

  it('suspend closes the stream without cancelling, and resumeIfNeeded re-attaches from the last seq', async () => {
    act(() => store().send('x'))
    await flush()
    act(() => {
      backend.emit(started())
      backend.emit(cardsPart())
    })
    act(() => store().suspend())
    expect(backend.cancelRun).not.toHaveBeenCalled()
    act(() => store().resumeIfNeeded())
    expect(backend.resumed[0]).toEqual({ runId: RUN, afterSeq: 2 })
  })

  it('410 on a finished run shows the final state from history, without an error', async () => {
    const message = (over: Partial<AiMessage>): AiMessage => ({
      id: 'm',
      seq: 1,
      role: 'assistant',
      status: 'complete',
      runId: RUN,
      createdAt: at,
      parts: [],
      ...over,
    })
    backend.getRun = jest.fn(
      async () =>
        ({
          id: RUN,
          state: 'completed',
          assistantMessageId: 'a1',
          finishedAt: at,
          failureReason: null,
          usage: { toolCalls: 1 },
        }) as unknown as AiRunStatus,
    )
    backend.getConversation = jest.fn(
      async (): Promise<AiConversationDetail> => ({
        conversation,
        hasMoreBefore: false,
        messages: [
          message({
            id: 'u1',
            role: 'user',
            runId: RUN,
            parts: [
              {
                partId: 'ut',
                messageId: 'u1',
                ordinal: 0,
                type: 'text',
                schemaVersion: 1,
                createdAt: at,
                payload: { text: 'x' },
              },
            ],
          }),
          message({
            id: 'a1',
            parts: [
              {
                partId: 'at',
                messageId: 'a1',
                ordinal: 0,
                type: 'text',
                schemaVersion: 1,
                createdAt: at,
                payload: { text: 'final answer' },
              },
            ],
          }),
        ],
      }),
    )
    act(() => store().send('x'))
    await flush()
    act(() => backend.emit(started()))
    await act(async () => {
      backend.end({ kind: 'cursor_expired' })
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(store().workspace.status).toBe('completed')
    expect(store().workspace.parts['at']).toBeDefined()
    expect(store().failure).toBeNull()
    expect(store().connection).toBe('idle')
    expect(backend.resumed).toHaveLength(0)
  })

  it('410 on a run that is still active shows history and re-attaches with no cursor', async () => {
    backend.getRun = jest.fn(
      async () =>
        ({
          id: RUN,
          state: 'running',
          usage: { toolCalls: 0 },
        }) as unknown as AiRunStatus,
    )
    act(() => store().send('x'))
    await flush()
    act(() => backend.emit(started()))
    await act(async () => {
      backend.end({ kind: 'cursor_expired' })
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(backend.resumed[0]).toEqual({ runId: RUN, afterSeq: null })
    expect(store().workspace.status).toBe('streaming')
  })

  it('a lost stream shows `lost`, and "check again" asks the server', async () => {
    backend.getRun = jest.fn(
      async () =>
        ({
          id: RUN,
          state: 'failed',
          failureReason: 'provider_unavailable',
          finishedAt: at,
          usage: { toolCalls: 0 },
        }) as unknown as AiRunStatus,
    )
    act(() => store().send('x'))
    await flush()
    act(() => backend.emit(started()))
    act(() => backend.end({ kind: 'lost' }))
    expect(store().connection).toBe('lost')
    await act(async () => store().recover())
    expect(store().workspace.status).toBe('failed')
    expect(store().workspace.terminal).toMatchObject({
      errorKey: 'ai.error.providerDown',
      retryable: true,
    })
    expect(store().connection).toBe('idle')
  })
})

describe('openConversation', () => {
  it('loads history through the same reducer and attaches to a run still going', async () => {
    const part = (id: string, mid: string, text: string) => ({
      partId: id,
      messageId: mid,
      ordinal: 0,
      type: 'text' as const,
      schemaVersion: 1 as const,
      createdAt: at,
      payload: { text },
    })
    backend.getConversation = jest.fn(
      async (): Promise<AiConversationDetail> => ({
        conversation,
        hasMoreBefore: false,
        messages: [
          {
            id: 'u1',
            seq: 1,
            role: 'user',
            status: 'complete',
            runId: RUN,
            createdAt: at,
            parts: [part('ut', 'u1', 'بنادول')],
          },
        ],
      }),
    )
    backend.getRun = jest.fn(
      async () =>
        ({
          id: RUN,
          state: 'running',
          usage: { toolCalls: 0 },
        }) as unknown as AiRunStatus,
    )
    await act(async () => store().openConversation(CONV))
    expect(store().conversationId).toBe(CONV)
    expect(store().messages).toEqual([
      { id: 'u1', role: 'user', text: 'بنادول' },
    ])
    expect(backend.resumed[0]).toEqual({ runId: RUN, afterSeq: null })
  })

  it('shows a gone conversation as an error', async () => {
    backend.getConversation = jest.fn(async () => {
      throw {
        response: {
          status: 404,
          data: { code: 'AI_CONVERSATION_NOT_FOUND' },
          headers: {},
        },
      }
    })
    await act(async () => store().openConversation('missing'))
    expect(store().failure?.errorKey).toBe('ai.error.conversationGone')
    expect(store().loadingHistory).toBe(false)
  })
})

describe('sign-out', () => {
  it('clears the conversation and closes the stream', async () => {
    act(() => store().send('x'))
    await flush()
    act(() => backend.emit(started()))
    await act(async () => {
      useAuthStore.setState({ token: null })
    })
    expect(store().messages).toEqual([])
    expect(store().workspace.status).toBe('idle')
    expect(backend.stream.close).toHaveBeenCalled()
  })
})
