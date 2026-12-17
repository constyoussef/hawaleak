import type { ReactElement } from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ThemeProvider } from '@/theme'
import { useReducedMotion } from 'react-native-reanimated'
import { ai } from '@/i18n/ai'
import { initialWorkspaceState, reduceWorkspace } from '@/lib/ai/reduceWorkspace'
import type { AiStreamEvent, TraceStep } from '@/lib/ai/types'
import { AiAgentTrace } from '../AiAgentTrace'

const step = (over: Partial<TraceStep> & Pick<TraceStep, 'id' | 'labelKey'>): TraceStep => ({
  kind: 'thinking',
  phase: 'understanding',
  tool: null,
  params: {},
  state: 'running',
  durationMs: null,
  ...over,
})

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
}
/** Providers around the tree; rerender needs them again, so tests pass trees through this. */
const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider>{ui}</ThemeProvider>
  </SafeAreaProvider>
)
const renderUi = (ui: ReactElement) => {
  const r = render(wrap(ui))
  return { ...r, rerender: (next: ReactElement) => r.rerender(wrap(next)) }
}

const mockReduced = useReducedMotion as unknown as jest.Mock

afterEach(() => {
  mockReduced.mockReturnValue(false)
  jest.useRealTimers()
})

describe('AiAgentTrace', () => {
  it('shows one row per step and grows as steps arrive', () => {
    const one = [step({ id: 'a', labelKey: 'ai.trace.locating' })]
    const { rerender, getAllByTestId, getByText } = renderUi(<AiAgentTrace steps={one} running durationMs={null} />)
    expect(getAllByTestId(/^trace-row-/)).toHaveLength(1)
    expect(getByText(ai.trace.locating)).toBeTruthy()
    const two = [
      step({ id: 'a', labelKey: 'ai.trace.locating', state: 'done' }),
      step({ id: 'b', kind: 'tool', labelKey: 'ai.trace.searchStationery', params: { radiusKm: 1 } }),
    ]
    rerender(<AiAgentTrace steps={two} running durationMs={null} />)
    expect(getAllByTestId(/^trace-row-/)).toHaveLength(2)
    expect(getByText(ai.trace.searchStationery({ radiusKm: 1 }))).toBeTruthy()
  })

  it('shows a spinner while a row runs and a check when it is done', () => {
    const steps = [
      step({ id: 'a', labelKey: 'ai.trace.locating', state: 'done' }),
      step({ id: 'b', labelKey: 'ai.trace.ranking' }),
    ]
    const { getAllByTestId } = renderUi(<AiAgentTrace steps={steps} running durationMs={null} />)
    expect(getAllByTestId('trace-check')).toHaveLength(1)
    expect(getAllByTestId('trace-spinner')).toHaveLength(1)
  })

  it('folds the same container into one chip when the run completes, and the chip unfolds it again', () => {
    const steps = [
      step({ id: 'a', labelKey: 'ai.trace.locating', state: 'done' }),
      step({ id: 'b', labelKey: 'ai.trace.ranking', state: 'done' }),
    ]
    const hidden = (r: ReturnType<typeof renderUi>) => r.getByTestId('trace-rows', { includeHiddenElements: true }).props.accessibilityElementsHidden
    const view = renderUi(<AiAgentTrace steps={steps} running durationMs={null} />)
    expect(hidden(view)).toBe(false)
    view.rerender(<AiAgentTrace steps={steps} running={false} durationMs={2100} />)
    // The rows stay mounted (one continuous fold), but are hidden from touch and screen readers.
    expect(view.queryAllByTestId(/^trace-row-/, { includeHiddenElements: true })).toHaveLength(2)
    expect(hidden(view)).toBe(true)
    const chip = view.getByText(ai.trace.chip({ count: 2, seconds: '2.1' }))
    fireEvent.press(chip)
    expect(hidden(view)).toBe(false)
    fireEvent.press(chip)
    expect(hidden(view)).toBe(true)
  })

  it('builds the trace from reducer events, with counters that land on the final numbers', () => {
    jest.useFakeTimers()
    const base = { runId: 'r', conversationId: 'c', at: '2026-12-16T10:00:00.000Z' }
    const events = [
      { ...base, id: 'r:1', seq: 1, type: 'run.started', payload: { userMessageId: 'u', assistantMessageId: 'm', state: 'running', startedAt: '', deadlineAt: '', locale: 'ar' } },
      { ...base, id: 'r:2', seq: 2, type: 'tool.started', payload: { toolExecutionId: 't', tool: 'places.search', statusKey: 'ai.status.searching', iteration: 1, labelKey: 'ai.trace.searchStationery', params: { radiusKm: 3 } } },
      { ...base, id: 'r:3', seq: 3, type: 'tool.completed', payload: { toolExecutionId: 't', tool: 'places.search', ok: true, durationMs: 9, resultCount: 3, failureKind: null, summaryKey: 'ai.trace.checked', params: { checked: 14, matching: 3 } } },
    ] as AiStreamEvent[]
    const state = events.reduce(reduceWorkspace, initialWorkspaceState)
    const { getByDisplayValue, getByText } = renderUi(<AiAgentTrace steps={state.trace} running durationMs={null} />)
    act(() => {
      jest.advanceTimersByTime(2000)
    })
    // The counters are UI-thread inputs; their last value is the real count.
    expect(getByDisplayValue('14')).toBeTruthy()
    expect(getByDisplayValue('3')).toBeTruthy()
    expect(getByText(/فحصت/)).toBeTruthy()
  })

  it('renders statically under Reduce Motion: all rows and final numbers at once', () => {
    mockReduced.mockReturnValue(true)
    const steps = [
      step({ id: 'a', labelKey: 'ai.trace.checked', params: { checked: 14, matching: 3 }, state: 'done' }),
    ]
    const { getByDisplayValue, getAllByTestId } = renderUi(<AiAgentTrace steps={steps} running durationMs={null} />)
    expect(getAllByTestId(/^trace-row-/)).toHaveLength(1)
    expect(getByDisplayValue('14')).toBeTruthy()
    expect(getByDisplayValue('3')).toBeTruthy()
  })
})
