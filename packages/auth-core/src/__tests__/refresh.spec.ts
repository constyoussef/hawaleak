/**
 * Tests for createRefresher, ported from apps/mobile/src/lib/__tests__/refresh.test.ts.
 */
import { UserRole, type AuthResponse } from '@hawaleak/types'
import { createRefresher } from '../refresh'

type Issued = AuthResponse['data']

const issued = (n: number): Issued => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  user: { id: 'u1', role: UserRole.PLACE_OWNER, email: null, phone: '+201000000000' },
})

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } })

function setup(post: (token: string) => Promise<Issued>, stored: string | null = 'refresh-0') {
  let token = stored
  const save = jest.fn(async (i: Issued) => {
    token = i.refreshToken ?? null
  })
  const postMock = jest.fn(post)
  const refresh = createRefresher({ getRefreshToken: () => token, post: postMock, save })
  return { refresh, post: postMock, save }
}

describe('createRefresher', () => {
  it('rotates the pair and returns the new access token', async () => {
    const { refresh, post, save } = setup(async () => issued(1))
    await expect(refresh()).resolves.toBe('access-1')
    expect(post).toHaveBeenCalledWith('refresh-0')
    expect(save).toHaveBeenCalledWith(issued(1))
  })

  it('sends one request for concurrent callers', async () => {
    let resolve!: (i: Issued) => void
    const { refresh, post } = setup(() => new Promise((r) => (resolve = r)))
    const all = Promise.all([refresh(), refresh(), refresh()])
    resolve(issued(1))
    await expect(all).resolves.toEqual(['access-1', 'access-1', 'access-1'])
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('uses the rotated token on the next refresh', async () => {
    let n = 0
    const { refresh, post } = setup(async () => issued(++n))
    await refresh()
    await refresh()
    expect(post.mock.calls).toEqual([['refresh-0'], ['refresh-1']])
  })

  it('returns null without a refresh token (sessions from older builds)', async () => {
    const { refresh, post } = setup(async () => issued(1), null)
    await expect(refresh()).resolves.toBeNull()
    expect(post).not.toHaveBeenCalled()
  })

  it.each([400, 401, 403])('returns null when the API refuses the token (%i)', async (status) => {
    const { refresh, save } = setup(async () => Promise.reject(httpError(status)))
    await expect(refresh()).resolves.toBeNull()
    expect(save).not.toHaveBeenCalled()
  })

  it('rejects on network errors and rate limits so the session is kept', async () => {
    await expect(setup(async () => Promise.reject(new Error('Network Error'))).refresh()).rejects.toThrow(
      'Network Error',
    )
    await expect(setup(async () => Promise.reject(httpError(429))).refresh()).rejects.toThrow('HTTP 429')
  })

  it('allows a new refresh after one fails', async () => {
    let fail = true
    const { refresh } = setup(async () => {
      if (fail) throw new Error('Network Error')
      return issued(1)
    })
    await expect(refresh()).rejects.toThrow()
    fail = false
    await expect(refresh()).resolves.toBe('access-1')
  })
})
