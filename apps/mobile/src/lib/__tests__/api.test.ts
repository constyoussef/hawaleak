import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { UserRole } from '@hawaleak/types'
import { api, logout } from '../api'
import { useAuthStore } from '@/store/useAuthStore'

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>()
  return {
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
    deleteItemAsync: async (k: string) => void store.delete(k),
  }
})

const user = { id: 'u1', role: UserRole.PLACE_OWNER, email: null, phone: '+201000000000' }

/** A fake API: one valid access token at a time, rotating refresh tokens. */
function fakeApi() {
  const state = {
    access: 'access-0',
    refresh: 'refresh-0',
    n: 0,
    refreshCalls: 0,
    logoutCalls: 0,
    refreshFails: null as null | 'refused' | 'network',
    seen: [] as InternalAxiosRequestConfig[],
  }
  const reply = (config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse => {
    const response = { config, status, statusText: String(status), headers: {}, data }
    if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response)
    return response
  }
  api.defaults.adapter = async (config) => {
    state.seen.push(config)
    if (config.url === '/auth/refresh') {
      state.refreshCalls++
      await new Promise((r) => setTimeout(r, 5))
      if (state.refreshFails === 'network') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
      const { refreshToken } = JSON.parse(config.data as string)
      if (state.refreshFails === 'refused' || refreshToken !== state.refresh) return reply(config, 401, {})
      state.n++
      state.access = `access-${state.n}`
      state.refresh = `refresh-${state.n}`
      return reply(config, 200, { data: { accessToken: state.access, refreshToken: state.refresh, user } })
    }
    if (config.url === '/auth/logout') {
      state.logoutCalls++
      return reply(config, 204, '')
    }
    if (config.url === '/auth/owner/login') return reply(config, 401, {})
    const ok = config.headers.Authorization === `Bearer ${state.access}`
    return reply(config, ok ? 200 : 401, ok ? { data: config.url } : {})
  }
  return state
}

const signIn = (token: string, refreshToken: string | null) =>
  useAuthStore.getState().setSession(token, user, refreshToken)

beforeEach(async () => {
  await useAuthStore.getState().signOut()
})

describe('api client sessions (P1.2)', () => {
  it('declares refresh support', async () => {
    const server = fakeApi()
    await api.get('/public').catch(() => undefined)
    expect(String(server.seen[0].headers['X-Client-Supports'])).toBe('categories,refresh')
  })

  it('refreshes once on 401, retries, and stores the new pair', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')
    server.access = 'access-expired' // the stored token no longer works

    const res = await api.get('/owner/places')
    expect(res.data).toEqual({ data: '/owner/places' })
    expect(server.refreshCalls).toBe(1)
    expect(useAuthStore.getState()).toMatchObject({ token: 'access-1', refreshToken: 'refresh-1' })
  })

  it('sends one refresh for parallel 401s', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')
    server.access = 'access-expired'

    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')])
    expect(results.map((r) => r.status)).toEqual([200, 200, 200])
    expect(server.refreshCalls).toBe(1)
  })

  it('signs out when the refresh token is refused', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')
    server.access = 'access-expired'
    server.refreshFails = 'refused'

    await expect(api.get('/owner/places')).rejects.toMatchObject({ response: { status: 401 } })
    expect(useAuthStore.getState().token).toBeNull()
  })

  it('signs out a session from an older build (no refresh token) on 401', async () => {
    const server = fakeApi()
    await signIn('old-long-token', null)

    await expect(api.get('/owner/places')).rejects.toBeDefined()
    expect(server.refreshCalls).toBe(0)
    expect(useAuthStore.getState().token).toBeNull()
  })

  it('keeps the session when refreshing fails offline', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')
    server.access = 'access-expired'
    server.refreshFails = 'network'

    await expect(api.get('/owner/places')).rejects.toBeDefined()
    expect(useAuthStore.getState()).toMatchObject({ token: 'access-0', refreshToken: 'refresh-0' })
  })

  it('does not treat a wrong password on a sign-in call as an expired session', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')

    await expect(api.post('/auth/owner/login', {})).rejects.toBeDefined()
    expect(server.refreshCalls).toBe(0)
    expect(useAuthStore.getState().token).toBe('access-0')
  })

  it('logout ends the server session and clears the device', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')

    await logout()
    expect(server.logoutCalls).toBe(1)
    expect(server.seen.at(-1)?.headers.Authorization).toBe('Bearer access-0')
    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null })
  })
})

describe('usage analytics calls (ADR-049)', () => {
  const answer = (status: number, data: unknown = {}) => {
    api.defaults.adapter = async (config) => {
      const response = { config, status, statusText: String(status), headers: {}, data }
      throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response)
    }
  }

  it('a usage 401 does not refresh or sign out a session', async () => {
    const server = fakeApi()
    await signIn('access-0', 'refresh-0')
    answer(401)
    await expect(api.post('/usage/events', {})).rejects.toMatchObject({ response: { status: 401 } })
    expect(server.refreshCalls).toBe(0)
    expect(useAuthStore.getState().token).toBe('access-0')
  })

  it('a usage 426 does not raise the update gate', async () => {
    const { useUpdateGate } = jest.requireActual('@/store/useUpdateGate')
    answer(426, { code: 'UPDATE_REQUIRED' })
    await expect(api.post('/usage/searches', {})).rejects.toBeDefined()
    expect(useUpdateGate.getState().required).toBe(false)
    // Control: the same answer to another route does raise it.
    await expect(api.get('/places')).rejects.toBeDefined()
    expect(useUpdateGate.getState().required).toBe(true)
    useUpdateGate.setState({ required: false })
  })

  it('a usage 429 is just an error', async () => {
    answer(429)
    await expect(api.post('/usage/events', {})).rejects.toMatchObject({ response: { status: 429 } })
    expect(useAuthStore.getState().token).toBeNull()
  })
})
