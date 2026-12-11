import { api } from '@/lib/api'
import { useAuthStore } from '@/store/useAuthStore'
import { useUsageStore } from '@/store/useUsageStore'
import {
  FLUSH_DELAY_MS,
  MAX_QUEUED,
  flushUsage,
  makeInstallId,
  queuedUsage,
  resetUsageForTests,
  setUsageEnabled,
  trackEvent,
  trackSearch,
} from '../usage'

jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))
jest.mock('@/lib/api', () => ({ api: { post: jest.fn() } }))
const post = api.post as jest.Mock
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const fail = (status?: number) =>
  Object.assign(new Error('x'), status ? { response: { status } } : {})

beforeEach(() => {
  jest.useFakeTimers()
  resetUsageForTests()
  post.mockReset()
  post.mockResolvedValue({ status: 204 })
  useUsageStore.setState({ enabled: true, installId: null })
  useAuthStore.setState({ token: null, hydrated: true })
})
afterEach(() => {
  resetUsageForTests()
  jest.useRealTimers()
})

describe('makeInstallId', () => {
  it('is a v4 UUID, different each time', () => {
    const a = makeInstallId()
    expect(a).toMatch(UUID)
    expect(makeInstallId()).not.toBe(a)
  })
  it('falls back to Math.random without crypto', () => {
    const original = globalThis.crypto
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true })
    try {
      expect(makeInstallId()).toMatch(UUID)
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true })
    }
  })
})

describe('event queue', () => {
  it('sends after the delay, in one request with the install id', async () => {
    trackEvent('APP_OPEN', { areaId: 'a1' })
    trackEvent('CALL', { placeId: 'p1' })
    expect(post).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(FLUSH_DELAY_MS)
    expect(post).toHaveBeenCalledTimes(1)
    const [url, body] = post.mock.calls[0]
    expect(url).toBe('/usage/events')
    expect(body.installId).toMatch(UUID)
    expect(body.events).toEqual([
      { kind: 'APP_OPEN', areaId: 'a1' },
      { kind: 'CALL', placeId: 'p1' },
    ])
    expect(queuedUsage()).toHaveLength(0)
    expect(useUsageStore.getState().installId).toBe(body.installId)
  })

  it('keeps one install id across batches', async () => {
    trackEvent('PLACE_VIEW', { placeId: 'p1' })
    await jest.advanceTimersByTimeAsync(FLUSH_DELAY_MS)
    trackEvent('PLACE_VIEW', { placeId: 'p2' })
    await jest.advanceTimersByTimeAsync(FLUSH_DELAY_MS)
    expect(post.mock.calls[1][1].installId).toBe(post.mock.calls[0][1].installId)
  })

  it('flushes at 20 queued events without waiting', async () => {
    for (let i = 0; i < 19; i++) trackEvent('PLACE_VIEW', { placeId: `p${i}` })
    expect(post).not.toHaveBeenCalled()
    trackEvent('PLACE_VIEW', { placeId: 'p19' })
    await jest.advanceTimersByTimeAsync(0)
    expect(post).toHaveBeenCalledTimes(1)
    expect(post.mock.calls[0][1].events).toHaveLength(20)
  })

  it('never sends more than 50 events in a request', async () => {
    post.mockRejectedValueOnce(fail()) // keep them queued while we add more
    for (let i = 0; i < 20; i++) trackEvent('PLACE_VIEW', { placeId: `a${i}` })
    await jest.advanceTimersByTimeAsync(0)
    for (let i = 0; i < 120; i++) trackEvent('PLACE_VIEW', { placeId: `b${i}` })
    expect(queuedUsage().length).toBeGreaterThan(50)
    await jest.advanceTimersByTimeAsync(1_000)
    const sizes = post.mock.calls.map((c) => c[1].events.length)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(50)
    expect(sizes.slice(1).reduce((a, b) => a + b, 0)).toBe(140)
  })

  it('flushes on demand (the app going to the background)', async () => {
    trackEvent('APP_OPEN')
    await flushUsage()
    expect(post).toHaveBeenCalledTimes(1)
    expect(queuedUsage()).toHaveLength(0)
  })

  it('keeps at most 200 events after failures, dropping the oldest', async () => {
    post.mockRejectedValue(fail())
    for (let i = 0; i < 250; i++) trackEvent('PLACE_VIEW', { placeId: `p${i}` })
    await jest.advanceTimersByTimeAsync(0)
    expect(queuedUsage().length).toBeLessThanOrEqual(MAX_QUEUED)
    for (let i = 0; i < 100; i++) trackEvent('PLACE_VIEW', { placeId: `q${i}` })
    expect(queuedUsage()).toHaveLength(MAX_QUEUED)
    expect(queuedUsage()[MAX_QUEUED - 1].placeId).toBe('q99')
    expect(queuedUsage().some((e) => e.placeId === 'p0')).toBe(false)
  })

  it('retries after a network error, 5xx or 429', async () => {
    for (const status of [undefined, 500, 429]) {
      resetUsageForTests()
      post.mockReset()
      post.mockRejectedValueOnce(fail(status))
      trackEvent('APP_OPEN')
      await flushUsage()
      expect(queuedUsage()).toHaveLength(1)
      await jest.advanceTimersByTimeAsync(60_000)
      expect(post).toHaveBeenCalledTimes(2)
      expect(queuedUsage()).toHaveLength(0)
    }
  })

  it('drops the batch on a 4xx other than 429', async () => {
    post.mockRejectedValue(fail(400))
    trackEvent('APP_OPEN')
    await flushUsage()
    expect(queuedUsage()).toHaveLength(0)
    await jest.advanceTimersByTimeAsync(120_000)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('never throws', async () => {
    post.mockImplementation(() => {
      throw new Error('sync boom')
    })
    trackEvent('APP_OPEN')
    await expect(flushUsage()).resolves.toBeUndefined()
  })
})

describe('opt-out and sessions', () => {
  it('disabled: nothing queued or sent, and the id is deleted', async () => {
    trackEvent('APP_OPEN')
    await flushUsage()
    expect(useUsageStore.getState().installId).not.toBeNull()
    trackEvent('CALL', { placeId: 'p1' }) // queued, then switched off
    setUsageEnabled(false)
    expect(queuedUsage()).toHaveLength(0)
    expect(useUsageStore.getState()).toMatchObject({ enabled: false, installId: null })
    post.mockClear()
    trackEvent('APP_OPEN')
    await trackSearch('panadol', 3)
    await jest.advanceTimersByTimeAsync(FLUSH_DELAY_MS * 3)
    expect(post).not.toHaveBeenCalled()
  })

  it('switching back on makes a new id later', async () => {
    trackEvent('APP_OPEN')
    await flushUsage()
    const first = useUsageStore.getState().installId
    setUsageEnabled(false)
    setUsageEnabled(true)
    expect(useUsageStore.getState().installId).toBeNull()
    trackEvent('APP_OPEN')
    await flushUsage()
    const second = useUsageStore.getState().installId
    expect(second).toMatch(UUID)
    expect(second).not.toBe(first)
  })

  it('a batch in flight when switched off is not put back', async () => {
    let reject: (e: Error) => void = () => undefined
    post.mockReturnValueOnce(new Promise((_, r) => (reject = r)))
    trackEvent('APP_OPEN')
    const flushing = flushUsage()
    await jest.advanceTimersByTimeAsync(0)
    setUsageEnabled(false)
    reject(fail())
    await flushing
    expect(queuedUsage()).toHaveLength(0)
  })

  it('signed in (staff or owner): nothing is sent', async () => {
    useAuthStore.setState({ token: 'jwt' })
    trackEvent('APP_OPEN')
    await trackSearch('panadol', 3)
    await jest.advanceTimersByTimeAsync(FLUSH_DELAY_MS * 3)
    expect(post).not.toHaveBeenCalled()
    expect(queuedUsage()).toHaveLength(0)
  })

  it('signing in while events wait drops them', async () => {
    trackEvent('APP_OPEN')
    useAuthStore.setState({ token: 'jwt' })
    await flushUsage()
    expect(post).not.toHaveBeenCalled()
    expect(queuedUsage()).toHaveLength(0)
  })
})

describe('trackSearch', () => {
  it('posts at once with no install id', async () => {
    useUsageStore.setState({ installId: 'abc' })
    await trackSearch('  panadol ', 4, 'area1')
    expect(post).toHaveBeenCalledTimes(1)
    const [url, body] = post.mock.calls[0]
    expect(url).toBe('/usage/searches')
    expect(body).toEqual({ query: 'panadol', resultCount: 4, areaId: 'area1' })
    expect(JSON.stringify(body)).not.toMatch(/install/i)
  })
  it('ignores an empty query and swallows failures', async () => {
    await trackSearch('   ', 0)
    expect(post).not.toHaveBeenCalled()
    post.mockRejectedValueOnce(fail(500))
    await expect(trackSearch('x', 0)).resolves.toBeUndefined()
  })
})
