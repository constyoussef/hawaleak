import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { api } from '@/lib/api'
import { IN_BOUNDS_DEBOUNCE_MS, useInBoundsPlaces } from '../usePlaces'

jest.mock('@/lib/api', () => ({ api: { get: jest.fn() } }))
jest.mock('../useUserLocation', () => ({ useUserLocation: () => ({ location: null, resolved: true }) }))
const get = api.get as jest.Mock

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)
const view = { minLng: 31.7901, minLat: 30.7201, maxLng: 31.8101, maxLat: 30.7451 }

describe('useInBoundsPlaces', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    get.mockReset()
    get.mockResolvedValue({ data: { items: [{ id: 'a' }], truncated: true } })
  })
  afterEach(() => jest.useRealTimers())

  it('queries nothing before the map reports a region', () => {
    renderHook(() => useInBoundsPlaces(null), { wrapper })
    act(() => void jest.advanceTimersByTime(1000))
    expect(get).not.toHaveBeenCalled()
  })

  it('waits for the pause, then asks with the rounded bbox and surfaces truncated', async () => {
    const { result } = renderHook(() => useInBoundsPlaces(view), { wrapper })
    act(() => void jest.advanceTimersByTime(IN_BOUNDS_DEBOUNCE_MS - 50))
    expect(get).not.toHaveBeenCalled()
    act(() => void jest.advanceTimersByTime(100))
    await waitFor(() => expect(result.current.places).toHaveLength(1))
    expect(get).toHaveBeenCalledWith('/places/in-bounds', { params: { bbox: '31.79,30.72,31.81,30.745', limit: 200 } })
    expect(result.current.truncated).toBe(true)
    expect(result.current.tooWide).toBe(false)
  })

  it('too wide: no new query, last results kept, no truncated hint', async () => {
    const { result, rerender } = renderHook(({ r }: { r: typeof view }) => useInBoundsPlaces(r), { wrapper, initialProps: { r: view } })
    act(() => void jest.advanceTimersByTime(500))
    await waitFor(() => expect(result.current.places).toHaveLength(1))
    rerender({ r: { ...view, minLng: 31.0 } })
    act(() => void jest.advanceTimersByTime(500))
    expect(result.current.tooWide).toBe(true)
    expect(result.current.truncated).toBe(false)
    expect(result.current.places).toHaveLength(1)
    expect(get).toHaveBeenCalledTimes(1)
  })
})
