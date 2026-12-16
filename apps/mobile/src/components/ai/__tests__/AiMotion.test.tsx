import type { ReactElement } from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ThemeProvider } from '@/theme'
import { useReducedMotion } from 'react-native-reanimated'
import { ai } from '@/i18n/ai'
import { AiMessage } from '../AiMessage'
import { AiSegmented } from '../AiSegmented'
import { AiStreamingText } from '../AiStreamingText'
import { Counter } from '../Counter'

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
}
const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider>{ui}</ThemeProvider>
  </SafeAreaProvider>
)
/** Like renderUi, but rerender keeps the providers. */
const renderUi = (ui: ReactElement) => {
  const r = render(wrap(ui))
  return { ...r, rerender: (next: ReactElement) => r.rerender(wrap(next)) }
}

const mockReduced = useReducedMotion as unknown as jest.Mock
afterEach(() => mockReduced.mockReturnValue(false))

describe('AiStreamingText', () => {
  it('shows every word with a caret while streaming, and no caret (but one readable label) when final', () => {
    const live = renderUi(<AiStreamingText text="one two three" streaming />)
    expect(live.getByText('two', { includeHiddenElements: true })).toBeTruthy()
    expect(live.getByTestId('stream-caret', { includeHiddenElements: true })).toBeTruthy()
    live.rerender(<AiStreamingText text="one two three" streaming={false} />)
    expect(live.queryByTestId('stream-caret')).toBeNull()
    expect(live.getByLabelText('one two three')).toBeTruthy()
  })

  it('renders the same words under Reduce Motion', () => {
    mockReduced.mockReturnValue(true)
    const { getByText, getByTestId } = renderUi(<AiStreamingText text="a b" streaming />)
    expect(getByText('b', { includeHiddenElements: true })).toBeTruthy()
    expect(getByTestId('stream-caret', { includeHiddenElements: true })).toBeTruthy()
  })
})

describe('AiMessage streaming to final', () => {
  const noop = () => {}
  const base = { role: 'assistant' as const, onSelectPlace: noop, onAction: noop, onChoose: noop }
  const part = {
    partId: 'p1',
    messageId: 'm',
    ordinal: 0,
    type: 'text' as const,
    schemaVersion: 1 as const,
    payload: { text: 'one two' },
    createdAt: '',
  }

  it('keeps the same words when the final part replaces the live buffer, and drops the caret', () => {
    const view = renderUi(<AiMessage {...base} liveText={[{ partId: 'p1', text: 'one two' }]} />)
    expect(view.getByTestId('stream-caret', { includeHiddenElements: true })).toBeTruthy()
    view.rerender(<AiMessage {...base} parts={[part]} />)
    expect(view.getByText('one')).toBeTruthy()
    expect(view.getByText('two')).toBeTruthy()
    expect(view.queryByTestId('stream-caret')).toBeNull()
  })
})

describe('AiSegmented', () => {
  const options = [
    { value: 'list', label: ai.view.list },
    { value: 'map', label: ai.view.map },
  ] as const

  it('marks the chosen segment and reports a change once', () => {
    const onChange = jest.fn()
    const { getByLabelText } = renderUi(<AiSegmented value="list" options={options} onChange={onChange} />)
    expect(getByLabelText(ai.view.list).props.accessibilityState.selected).toBe(true)
    fireEvent.press(getByLabelText(ai.view.list))
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.press(getByLabelText(ai.view.map))
    expect(onChange).toHaveBeenCalledWith('map')
  })
})

describe('Counter', () => {
  it('holds the final value (the tick runs on the UI thread)', () => {
    const { getByDisplayValue } = renderUi(<Counter value={14} />)
    expect(getByDisplayValue('14')).toBeTruthy()
  })
})
