import { AppState } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { flushUsage, trackEvent } from '@/lib/usage'
import { REOPEN_AFTER_MS, useUsageLifecycle } from '../useUsageLifecycle'

jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn(), flushUsage: jest.fn() }))
let mockArea: { data?: { id: string }; isPending: boolean } = { data: { id: 'area1' }, isPending: false }
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea }))

type Listener = (s: string) => void
let listener: Listener = () => undefined
let now = 1_000_000

beforeEach(() => {
  jest.useFakeTimers()
  ;(trackEvent as jest.Mock).mockReset()
  ;(flushUsage as jest.Mock).mockReset()
  mockArea = { data: { id: 'area1' }, isPending: false }
  now = 1_000_000
  jest.spyOn(Date, 'now').mockImplementation(() => now)
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: Listener) => {
    listener = l
    return { remove: jest.fn() }
  }) as never)
})
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

const send = (state: string) => act(() => listener(state))

describe('useUsageLifecycle', () => {
  it('counts APP_OPEN on cold start with the area', () => {
    renderHook(() => useUsageLifecycle())
    expect(trackEvent).toHaveBeenCalledTimes(1)
    expect(trackEvent).toHaveBeenCalledWith('APP_OPEN', { areaId: 'area1' })
  })

  it('waits for the area, then gives up after a while', () => {
    mockArea = { isPending: true }
    renderHook(() => useUsageLifecycle())
    expect(trackEvent).not.toHaveBeenCalled()
    act(() => jest.advanceTimersByTime(8_000))
    expect(trackEvent).toHaveBeenCalledWith('APP_OPEN', { areaId: undefined })
  })

  it('flushes when the app goes to the background', () => {
    renderHook(() => useUsageLifecycle())
    send('background')
    expect(flushUsage).toHaveBeenCalledTimes(1)
  })

  it('counts a new open only after 30 minutes away', () => {
    renderHook(() => useUsageLifecycle())
    ;(trackEvent as jest.Mock).mockClear()
    send('background')
    now += REOPEN_AFTER_MS - 1
    send('active')
    expect(trackEvent).not.toHaveBeenCalled()
    send('background')
    now += REOPEN_AFTER_MS
    send('active')
    expect(trackEvent).toHaveBeenCalledWith('APP_OPEN', { areaId: 'area1' })
  })

  it('an inactive blip then background keeps the first leave time', () => {
    renderHook(() => useUsageLifecycle())
    ;(trackEvent as jest.Mock).mockClear()
    send('inactive')
    now += 20 * 60_000
    send('background')
    now += 15 * 60_000
    send('active')
    expect(trackEvent).toHaveBeenCalledTimes(1)
  })
})
