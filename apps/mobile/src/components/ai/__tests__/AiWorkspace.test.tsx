import { act, fireEvent } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ToastProvider } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { createMockStreamClient } from '@/lib/ai/mockStream'
import { useAiWorkspaceStore, setAiClientForTests } from '@/store/useAiWorkspaceStore'
import { AiWorkspace } from '../AiWorkspace'

beforeEach(() => {
  jest.useFakeTimers()
  setAiClientForTests(createMockStreamClient())
  useAiWorkspaceStore.getState().reset()
})
afterEach(() => {
  useAiWorkspaceStore.getState().reset()
  jest.useRealTimers()
})

const run = (ms = 60_000) => act(() => void jest.advanceTimersByTime(ms))

describe('AiWorkspace', () => {
  it('suggestion chips of the empty state send that text', () => {
    const { getByText } = renderUi(
      <ToastProvider>
        <AiWorkspace />
      </ToastProvider>,
    )
    fireEvent.press(getByText(ai.suggestion.paper))
    expect(useAiWorkspaceStore.getState().messages[0]).toMatchObject({ role: 'user', text: ai.suggestion.paper })
  })

  it('after a run: the trace folds into a chip and follow-up chips appear; "open now" sends and filters', () => {
    const { getByText, queryByText, getAllByText } = renderUi(
      <ToastProvider>
        <AiWorkspace />
      </ToastProvider>,
    )
    act(() => useAiWorkspaceStore.getState().send(ai.suggestion.paper))
    run()
    expect(useAiWorkspaceStore.getState().workspace.status).toBe('completed')
    expect(getByText(new RegExp(ai.trace.chip({ count: 99, seconds: '0.0' }).split('99')[0] ?? ''))).toBeTruthy()
    expect(getAllByText(ai.availability.unknown)).toHaveLength(3)
    expect(getByText(ai.followup.nearest)).toBeTruthy()
    expect(queryByText(ai.followup.map)).toBeNull() // the map view is already the default for 3 results

    fireEvent.press(getByText(ai.followup.openNow))
    expect(useAiWorkspaceStore.getState().messages.some((m) => m.text === ai.followup.openNow)).toBe(true)
    run()
    expect(useAiWorkspaceStore.getState().workspace.status).toBe('completed')
    expect(getAllByText(ai.availability.unknown)).toHaveLength(3 + 2)
  })
})
