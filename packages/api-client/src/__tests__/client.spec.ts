/**
 * Tests for createApiClient with a custom axios adapter (no network, no extra
 * dependency). New in P4.0.1; the rules mirror apps/mobile/src/lib/api.ts.
 */
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { createApiClient } from '../client'

type Seen = { url?: string; auth?: string; version?: string }

/** Answers each request with the next scripted status (200 once the script runs out). */
function setup(statuses: number[], opts: { token?: string | null; refresh?: () => Promise<string | null> } = {}) {
  let token: string | null = opts.token === undefined ? 'old' : opts.token
  const seen: Seen[] = []
  const queue = [...statuses]
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    seen.push({
      url: config.url,
      auth: config.headers.Authorization as string | undefined,
      version: config.headers['X-App-Version'] as string | undefined,
    })
    const status = queue.shift() ?? 200
    const data = status === 426 ? { code: 'UPDATE_REQUIRED' } : { ok: true }
    const response = { data, status, statusText: '', headers: {}, config }
    if (status >= 400) throw new AxiosError(`HTTP ${status}`, undefined, config, null, response)
    return response
  }
  const refresh = jest.fn(
    opts.refresh ??
      (async () => {
        token = 'new'
        return 'new'
      }),
  )
  const onSessionOver = jest.fn()
  const onUpdateRequired = jest.fn()
  const api = createApiClient({
    baseURL: 'http://api.test',
    appVersion: '1.2.3+9',
    getAccessToken: () => token,
    refresh,
    onSessionOver,
    onUpdateRequired,
  })
  api.defaults.adapter = adapter
  return { api, seen, refresh, onSessionOver, onUpdateRequired, setToken: (t: string | null) => (token = t) }
}

describe('createApiClient', () => {
  it('sets the baseURL and the 15 s default timeout', () => {
    const { api } = setup([])
    expect(api.defaults.baseURL).toBe('http://api.test')
    expect(api.defaults.timeout).toBe(15_000)
  })

  it('sends X-App-Version', async () => {
    const { api, seen } = setup([], { token: null })
    await api.get('/places')
    expect(seen[0].version).toBe('1.2.3+9')
  })

  it('sends the bearer token when there is one, and none otherwise', async () => {
    const a = setup([])
    await a.api.get('/places')
    expect(a.seen[0].auth).toBe('Bearer old')
    const b = setup([], { token: null })
    await b.api.get('/places')
    expect(b.seen[0].auth).toBeUndefined()
  })

  it('on 401 refreshes once and retries once with the new token', async () => {
    const { api, seen, refresh, onSessionOver } = setup([401, 200])
    const res = await api.get('/places')
    expect(res.status).toBe(200)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(seen.map((s) => s.auth)).toEqual(['Bearer old', 'Bearer new'])
    expect(onSessionOver).not.toHaveBeenCalled()
  })

  it('ends the session when refresh resolves null', async () => {
    const { api, seen, onSessionOver } = setup([401], { refresh: async () => null })
    await expect(api.get('/places')).rejects.toMatchObject({ response: { status: 401 } })
    expect(onSessionOver).toHaveBeenCalledTimes(1)
    expect(seen).toHaveLength(1)
  })

  it('keeps the session when refresh rejects (offline)', async () => {
    const { api, onSessionOver } = setup([401], {
      refresh: async () => {
        throw new Error('Network Error')
      },
    })
    await expect(api.get('/places')).rejects.toMatchObject({ response: { status: 401 } })
    expect(onSessionOver).not.toHaveBeenCalled()
  })

  it('does not refresh requests that had no token', async () => {
    const { api, refresh, onSessionOver } = setup([401], { token: null })
    await expect(api.get('/places')).rejects.toMatchObject({ response: { status: 401 } })
    expect(refresh).not.toHaveBeenCalled()
    expect(onSessionOver).not.toHaveBeenCalled()
  })

  it('does not refresh /auth/ calls (wrong password, or the refresh call itself)', async () => {
    const { api, refresh, onSessionOver } = setup([401])
    await expect(api.post('/auth/refresh', {})).rejects.toMatchObject({ response: { status: 401 } })
    expect(refresh).not.toHaveBeenCalled()
    expect(onSessionOver).not.toHaveBeenCalled()
  })

  it('reuses a token another request already refreshed', async () => {
    const { api, seen, refresh, setToken } = setup([401, 200])
    // The store moves on to a new token while this request is in flight.
    const original = api.defaults.adapter as AxiosAdapter
    api.defaults.adapter = async (config) => {
      setToken('newer')
      return original(config)
    }
    await api.get('/places')
    expect(refresh).not.toHaveBeenCalled()
    expect(seen.map((s) => s.auth)).toEqual(['Bearer old', 'Bearer newer'])
  })

  it('ends the session when the retry is still refused, and retries only once', async () => {
    const { api, seen, refresh, onSessionOver } = setup([401, 401])
    await expect(api.get('/places')).rejects.toMatchObject({ response: { status: 401 } })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(seen).toHaveLength(2)
    expect(onSessionOver).toHaveBeenCalledTimes(1)
  })

  it('does not touch the session on other errors', async () => {
    const { api, refresh, onSessionOver, onUpdateRequired } = setup([500])
    await expect(api.get('/places')).rejects.toMatchObject({ response: { status: 500 } })
    expect(refresh).not.toHaveBeenCalled()
    expect(onSessionOver).not.toHaveBeenCalled()
    expect(onUpdateRequired).not.toHaveBeenCalled()
  })

  it('calls onUpdateRequired on 426 UPDATE_REQUIRED, then rejects without refreshing', async () => {
    const { api, refresh, onUpdateRequired, onSessionOver } = setup([426])
    await expect(api.get('/places')).rejects.toMatchObject({ response: { status: 426 } })
    expect(onUpdateRequired).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
    expect(onSessionOver).not.toHaveBeenCalled()
  })
})
