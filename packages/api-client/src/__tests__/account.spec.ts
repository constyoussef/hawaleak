import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { createApiClient } from '../client'
import { accountErrorCode, changePassword, deleteAccount, deleteRiderAccount, soleOwnerBusinesses } from '../account'

function client(respond: (config: InternalAxiosRequestConfig) => { status: number; data: unknown }) {
  const seen: { url?: string; body?: unknown }[] = []
  const adapter: AxiosAdapter = async (config) => {
    seen.push({ url: config.url, body: config.data ? JSON.parse(config.data as string) : undefined })
    const { status, data } = respond(config)
    const response = { data, status, statusText: '', headers: {}, config }
    if (status >= 400) throw new AxiosError(`HTTP ${status}`, undefined, config, null, response)
    return response
  }
  const api = createApiClient({
    baseURL: 'http://x',
    appVersion: '1.0.0 (1)',
    getAccessToken: () => 't',
    refresh: async () => null,
    onSessionOver: jest.fn(),
    onUpdateRequired: jest.fn(),
  })
  api.defaults.adapter = adapter
  return { api, seen }
}

describe('account client', () => {
  it('changePassword posts the two passwords and returns the data', async () => {
    const { api, seen } = client(() => ({ status: 200, data: { data: { sessionsRevoked: 2 } } }))
    await expect(changePassword(api, { currentPassword: 'a', newPassword: 'bbbbbbbb' })).resolves.toEqual({ sessionsRevoked: 2 })
    expect(seen[0]).toEqual({ url: '/account/password', body: { currentPassword: 'a', newPassword: 'bbbbbbbb' } })
  })

  it('deleteAccount always sends confirm: true', async () => {
    const { api, seen } = client(() => ({ status: 200, data: { data: { deleted: true } } }))
    await deleteAccount(api, { password: 'pw' })
    expect(seen[0]).toEqual({ url: '/account/delete', body: { password: 'pw', confirm: true } })
  })

  it('deleteRiderAccount posts confirm: true to /rider/auth/delete', async () => {
    const { api, seen } = client(() => ({ status: 200, data: { data: { deleted: true } } }))
    await deleteRiderAccount(api, { password: 'pw' })
    expect(seen[0]).toEqual({ url: '/rider/auth/delete', body: { password: 'pw', confirm: true } })
  })

  it('a wrong password (400) does not sign the person out, and the error code can be read', async () => {
    const { api } = client(() => ({ status: 400, data: { code: 'INVALID_PASSWORD' } }))
    const err = await deleteAccount(api, { password: 'x' }).catch((e) => e)
    expect(accountErrorCode(err)).toBe('INVALID_PASSWORD')
    expect(soleOwnerBusinesses(err)).toEqual([])
  })

  it('reads the blocking businesses of a SOLE_OWNER error', async () => {
    const businesses = [{ id: 'b1', name: 'Shop', status: 'ACTIVE' }]
    const { api } = client(() => ({ status: 409, data: { code: 'SOLE_OWNER', businesses } }))
    const err = await deleteAccount(api, { password: 'x' }).catch((e) => e)
    expect(accountErrorCode(err)).toBe('SOLE_OWNER')
    expect(soleOwnerBusinesses(err)).toEqual(businesses)
  })
})
