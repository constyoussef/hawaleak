import * as SecureStore from 'expo-secure-store'
import { UserRole } from '@hawaleak/types'
import { secureTokenStore } from '@/lib/secureTokenStore'

const mockMem = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockMem.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockMem.delete(k)),
}))

const session = {
  accessToken: 'a1',
  refreshToken: 'r1',
  accessTokenExpiresAt: '2026-12-12T10:00:00.000Z',
  user: {
    id: 'u1',
    role: UserRole.PLACE_OWNER,
    email: null,
    phone: '01000000000',
  },
}

beforeEach(() => mockMem.clear())

describe('secureTokenStore', () => {
  it('is empty at first', async () => {
    expect(await secureTokenStore.get()).toBeNull()
  })

  it('round-trips a session', async () => {
    await secureTokenStore.set(session)
    expect(await secureTokenStore.get()).toEqual(session)
    expect(SecureStore.setItemAsync).toHaveBeenCalled()
  })

  it('drops a stale refresh token when the new session has none', async () => {
    await secureTokenStore.set(session)
    await secureTokenStore.set({ accessToken: 'a2', user: session.user })
    expect(await secureTokenStore.get()).toEqual({
      accessToken: 'a2',
      user: session.user,
    })
  })

  it('clear forgets everything', async () => {
    await secureTokenStore.set(session)
    await secureTokenStore.clear()
    expect(mockMem.size).toBe(0)
    expect(await secureTokenStore.get()).toBeNull()
  })

  it('treats corrupt stored data as no session', async () => {
    mockMem.set('hawaleak_delivery_access', 'a')
    mockMem.set('hawaleak_delivery_meta', '{not json')
    expect(await secureTokenStore.get()).toBeNull()
  })
})
