import { renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/store/useAuthStore'
import { useAiEntry, useAiFlag } from '../useAiAccess'

const mockGet = jest.fn()
jest.mock('@/lib/api', () => ({
  api: { get: (...a: unknown[]) => mockGet(...a) },
}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))

let client: QueryClient
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
)

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  mockGet.mockReset()
  mockPush.mockReset()
  useAuthStore.setState({ token: null, hydrated: true })
})

describe('the ai flag (GET /health)', () => {
  it('is on only when /health says ai: true', async () => {
    mockGet.mockResolvedValue({ data: { status: 'ok', ai: true } })
    const { result } = renderHook(() => useAiEntry(), { wrapper })
    expect(result.current.visible).toBe(false) // loading counts as off
    await waitFor(() => expect(result.current.visible).toBe(true))
    expect(mockGet).toHaveBeenCalledWith('/health')
  })

  it.each([
    [
      'ai: false',
      () => mockGet.mockResolvedValue({ data: { status: 'ok', ai: false } }),
    ],
    [
      'no ai field (an older API)',
      () => mockGet.mockResolvedValue({ data: { status: 'ok' } }),
    ],
    ['/health failing', () => mockGet.mockRejectedValue(new Error('down'))],
  ])('is off for %s', async (_name, arrange) => {
    arrange()
    const { result } = renderHook(() => useAiFlag(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.flagOn).toBe(false)
  })
})

describe('the entry point', () => {
  beforeEach(() => mockGet.mockResolvedValue({ data: { ai: true } }))

  it('opens the sign-in sheet when signed out, keeping the question, and calls no AI route', async () => {
    const { result } = renderHook(() => useAiEntry(), { wrapper })
    await waitFor(() => expect(result.current.visible).toBe(true))
    result.current.open('دوا')
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/ai/sign-in',
      params: expect.objectContaining({ q: 'دوا' }),
    })
    expect(mockGet.mock.calls.every(([path]) => path === '/health')).toBe(true)
  })

  it('opens the workspace when signed in', async () => {
    useAuthStore.setState({ token: 'tok' })
    const { result } = renderHook(() => useAiEntry(), { wrapper })
    await waitFor(() => expect(result.current.visible).toBe(true))
    result.current.open()
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/ai',
      params: undefined,
    })
  })
})
