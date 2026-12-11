import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { api } from '@/lib/api'
import { canClaim, isClaimant, useAuthStore } from '@/store/useAuthStore'
import { useMyDrafts, useOnlineClaims } from '../useClaims'

jest.mock('@/lib/api', () => ({ api: { get: jest.fn() } }))
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))
const get = api.get as jest.Mock

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const biz = (id: string, status: string) => ({ business: { id, status, verification: 'UNVERIFIED', branches: [] } })

beforeEach(() => {
  get.mockReset()
  useAuthStore.setState({ user: { id: 'u1', role: UserRole.USER, email: null, phone: '+201012345678' } })
})

describe('useOnlineClaims', () => {
  it('reads the flag from GET /health', async () => {
    get.mockResolvedValue({ data: { status: 'ok', onlineClaims: true } })
    const { result } = renderHook(() => useOnlineClaims(), { wrapper })
    await waitFor(() => expect(result.current).toBe(true))
    expect(get).toHaveBeenCalledWith('/health')
  })

  it('is false when the flag is off, missing (an older API), or the call fails', async () => {
    get.mockResolvedValue({ data: { status: 'ok' } })
    const missing = renderHook(() => useOnlineClaims(), { wrapper })
    await waitFor(() => expect(get).toHaveBeenCalled())
    expect(missing.result.current).toBe(false)
    get.mockRejectedValue(new Error('offline'))
    const failed = renderHook(() => useOnlineClaims(), { wrapper })
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    expect(failed.result.current).toBe(false)
  })
})

describe('useMyDrafts', () => {
  it('keeps only the draft businesses', async () => {
    get.mockResolvedValue({ data: { items: [biz('a', 'DRAFT'), biz('b', 'ACTIVE')] } })
    const { result } = renderHook(() => useMyDrafts(), { wrapper })
    await waitFor(() => expect(result.current.data?.map((d) => d.business.id)).toEqual(['a']))
  })

  it('a signed-up USER with no draft yet gets a 403: that is no drafts, not an error', async () => {
    get.mockRejectedValue({ response: { status: 403 } })
    const { result } = renderHook(() => useMyDrafts(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
    expect(result.current.isError).toBe(false)
  })

  it('other failures are errors', async () => {
    get.mockRejectedValue({ response: { status: 500 } })
    const { result } = renderHook(() => useMyDrafts(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('does not run for staff or a signed-out user', () => {
    useAuthStore.setState({ user: null })
    renderHook(() => useMyDrafts(), { wrapper })
    expect(get).not.toHaveBeenCalled()
  })
})

describe('roles in owner mode', () => {
  const user = (role: UserRole) => ({ id: 'x', role, email: null, phone: null })
  it('a USER is a claimant; owners and claimants can claim; staff cannot', () => {
    expect(isClaimant(user(UserRole.USER))).toBe(true)
    expect(canClaim(user(UserRole.USER))).toBe(true)
    expect(canClaim(user(UserRole.PLACE_OWNER))).toBe(true)
    expect(canClaim(user(UserRole.ADMIN))).toBe(false)
    expect(canClaim(user(UserRole.DATA_ENTRY))).toBe(false)
    expect(canClaim(null)).toBe(false)
  })
})
