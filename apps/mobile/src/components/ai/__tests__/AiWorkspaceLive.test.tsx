import { act, fireEvent } from '@testing-library/react-native'
import { ScrollView } from 'react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ToastProvider } from '@/components/ui'
import { cardsPart, completed, ev, fakeBackend, resetSeq, started } from '@/lib/ai/__tests__/fixtures'
import { setAiBackendForTests, useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { useAuthStore } from '@/store/useAuthStore'
import { AiWorkspace } from '../AiWorkspace'

jest.mock('@/lib/ai/locationContext', () => ({
  resolveLocationContext: async () => ({ mode: 'area', areaSlug: 'faqous' }),
  requestDeviceLocation: jest.fn(),
}))

const thinking = (phase: string) => ev('agent.thinking', { phase, statusKey: 'ai.status.planning', iteration: 1 })
const toolStarted = (id: string) => ev('tool.started', { toolExecutionId: id, tool: 'places.search', statusKey: 'ai.status.searching' })
const toolDone = (id: string, n: number) =>
  ev('tool.completed', { toolExecutionId: id, tool: 'places.search', ok: true, durationMs: 5, resultCount: n, failureKind: null })

describe('a live run in the workspace', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    resetSeq()
    useAuthStore.setState({ token: 'tok', hydrated: true })
  })
  afterEach(() => {
    useAiWorkspaceStore.getState().reset()
    jest.useRealTimers()
  })

  it('returns to the start of the answer when the run completes, even with a follow-the-bottom scroll still queued', async () => {
    const backend = fakeBackend()
    setAiBackendForTests(backend)
    useAiWorkspaceStore.getState().reset()
    const view = renderUi(
      <ToastProvider>
        <AiWorkspace />
      </ToastProvider>,
    )
    await act(async () => {
      useAiWorkspaceStore.getState().send('دوا بنادول')
      await jest.advanceTimersByTimeAsync(0)
    })
    act(() => backend.emit(started()))

    const scroll = view.UNSAFE_getByType(ScrollView)
    const scrollTo = jest.fn()
    const scrollToEnd = jest.fn()
    ;(scroll.instance as unknown as Record<string, unknown>).scrollTo = scrollTo
    ;(scroll.instance as unknown as Record<string, unknown>).scrollToEnd = scrollToEnd

    // The assistant message sits 400 px down; content keeps growing while the run streams.
    const assistantId = useAiWorkspaceStore.getState().messages.find((m) => m.role === 'assistant')!.id
    const slot = view.UNSAFE_getAllByProps({ collapsable: false }).find((n) => typeof n.props.onLayout === 'function')
    expect(assistantId).toBeTruthy()
    for (const n of view.UNSAFE_getAllByProps({ collapsable: false })) {
      if (typeof n.props.onLayout === 'function') n.props.onLayout({ nativeEvent: { layout: { y: 400, x: 0, width: 300, height: 600 } } })
    }
    expect(slot).toBeTruthy()

    act(() => {
      backend.emit(cardsPart())
      fireEvent(scroll, 'contentSizeChange', 300, 2000) // queues a scroll to the end
    })
    act(() => {
      backend.emit(completed())
      backend.end({ kind: 'terminal', event: completed() as never })
    })
    expect(useAiWorkspaceStore.getState().workspace.status).toBe('completed')
    expect(scrollTo).toHaveBeenCalled()

    // The queued scroll-to-end must not win, and late layout (cards, map) returns to the start again.
    scrollTo.mockClear()
    await act(async () => {
      await jest.advanceTimersByTimeAsync(300)
    })
    expect(scrollToEnd).not.toHaveBeenCalled()
    act(() => void fireEvent(scroll, 'contentSizeChange', 300, 2600))
    expect(scrollToEnd).not.toHaveBeenCalled()
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: expect.any(Number) }))
    const y = (scrollTo.mock.calls.at(-1)![0] as { y: number }).y
    expect(y).toBeGreaterThan(300) // the top of the answer, not the bottom

    // Once the person drags, the view is theirs.
    act(() => void fireEvent(scroll, 'scrollBeginDrag'))
    scrollTo.mockClear()
    act(() => void fireEvent(scroll, 'contentSizeChange', 300, 3000))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('shows a realistic repeated search as a handful of rows, with the highest count', async () => {
    const backend = fakeBackend()
    setAiBackendForTests(backend)
    useAiWorkspaceStore.getState().reset()
    await act(async () => {
      useAiWorkspaceStore.getState().send('ورق وقلم')
      await jest.advanceTimersByTimeAsync(0)
    })
    act(() => {
      backend.emit(started())
      backend.emit(thinking('understanding'))
      backend.emit(thinking('retrieving_context'))
      backend.emit(thinking('planning'))
      backend.emit(toolStarted('c1'))
      backend.emit(ev('tool.completed', { toolExecutionId: 'c1', tool: 'categories.list', ok: true, durationMs: 1, resultCount: 9, failureKind: null }))
      for (let round = 1; round <= 5; round += 1) {
        backend.emit(thinking('planning'))
        backend.emit(toolStarted(`s${round}`))
        backend.emit(toolDone(`s${round}`, round === 3 ? 7 : round))
        backend.emit(thinking('evaluating'))
      }
      backend.emit(thinking('responding'))
      backend.emit(completed())
    })
    const { trace } = useAiWorkspaceStore.getState().workspace
    const keys = trace.map((t) => t.labelKey)
    expect(trace.length).toBeLessThanOrEqual(7)
    expect(new Set(trace.map((t) => `${t.kind}:${t.groupKey}`)).size).toBe(trace.length)
    // one searching row, ended as "found 7" (the highest round), not the last round's 5
    const found = trace.filter((t) => t.labelKey === 'ai.trace.done.found')
    expect(found).toHaveLength(1)
    expect(found[0]!.params).toEqual({ count: 7 })
    expect(keys.filter((k) => k === 'ai.trace.phase.planning')).toHaveLength(1)
    expect(keys.filter((k) => k === 'ai.trace.phase.evaluating')).toHaveLength(1)
    expect(trace.every((t) => t.state === 'done')).toBe(true)
  })
})
