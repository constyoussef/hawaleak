import { renderHook } from '@testing-library/react-native'
import { trackSearch } from '@/lib/usage'
import { SEARCH_SETTLE_MS, normalizeQuery, useSearchTracking } from '../useSearchTracking'

jest.mock('@/lib/usage', () => ({ trackSearch: jest.fn() }))
const track = trackSearch as jest.Mock

type Props = { query: string; settled: boolean; resultCount: number; areaId?: string }
const initial: Props = { query: '', settled: false, resultCount: 0, areaId: 'a1' }

beforeEach(() => {
  jest.useFakeTimers()
  track.mockReset()
})
afterEach(() => jest.useRealTimers())

describe('useSearchTracking', () => {
  it('records a settled query once, after 2 s', () => {
    const { rerender } = renderHook((p: Props) => useSearchTracking(p), { initialProps: initial })
    rerender({ ...initial, query: 'Panadol', settled: true, resultCount: 5 })
    jest.advanceTimersByTime(SEARCH_SETTLE_MS - 1)
    expect(track).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(track).toHaveBeenCalledWith('panadol', 5, 'a1')
    // Same query again (different case, a new count): still once.
    rerender({ ...initial, query: 'panadol ', settled: true, resultCount: 6 })
    jest.advanceTimersByTime(10_000)
    expect(track).toHaveBeenCalledTimes(1)
  })

  it('does not record keystrokes: only the query that stayed', () => {
    const { rerender } = renderHook((p: Props) => useSearchTracking(p), { initialProps: initial })
    for (const q of ['p', 'pa', 'pan', 'pana']) {
      rerender({ ...initial, query: q, settled: true, resultCount: 1 })
      jest.advanceTimersByTime(500)
    }
    jest.advanceTimersByTime(SEARCH_SETTLE_MS)
    expect(track).toHaveBeenCalledTimes(1)
    expect(track.mock.calls[0][0]).toBe('pana')
  })

  it('waits for the results to be loaded, and skips empty queries', () => {
    const { rerender } = renderHook((p: Props) => useSearchTracking(p), { initialProps: initial })
    rerender({ ...initial, query: 'x', settled: false })
    jest.advanceTimersByTime(10_000)
    rerender({ ...initial, query: '  ', settled: true })
    jest.advanceTimersByTime(10_000)
    expect(track).not.toHaveBeenCalled()
  })

  it('records a settled query when the screen is left early', () => {
    const { rerender, unmount } = renderHook((p: Props) => useSearchTracking(p), { initialProps: initial })
    rerender({ ...initial, query: 'dentist', settled: true, resultCount: 0 })
    jest.advanceTimersByTime(500)
    unmount()
    expect(track).toHaveBeenCalledWith('dentist', 0, 'a1')
    jest.advanceTimersByTime(10_000)
    expect(track).toHaveBeenCalledTimes(1)
  })

  it('does not record an unsettled query on leaving', () => {
    const { rerender, unmount } = renderHook((p: Props) => useSearchTracking(p), { initialProps: initial })
    rerender({ ...initial, query: 'dentist', settled: false })
    unmount()
    expect(track).not.toHaveBeenCalled()
  })
})

describe('normalizeQuery', () => {
  it('trims, lowers and collapses spaces', () => {
    expect(normalizeQuery('  Dr   Ahmed ')).toBe('dr ahmed')
  })
})
