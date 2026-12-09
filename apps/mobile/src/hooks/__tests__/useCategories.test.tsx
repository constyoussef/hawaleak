import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import type { Category } from '@hawaleak/types'
import { api } from '@/lib/api'
import { BUILTIN_CATEGORIES } from '@/lib/categories'

// jest.setup.js stands in a fake for component tests; this file tests the real hook.
jest.unmock('@/hooks/useCategories')
const { useCategories } = jest.requireActual('@/hooks/useCategories') as typeof import('@/hooks/useCategories')

jest.mock('@/lib/api', () => ({ api: { get: jest.fn() } }))
const get = api.get as jest.Mock

const bakery = { ...BUILTIN_CATEGORIES[0], id: 'cat_bakery', slug: 'bakery', legacyType: null, attributes: [] } as Category

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useCategories', () => {
  beforeEach(() => get.mockReset())

  it('answers with the built-ins before the first fetch, then with the API list', async () => {
    let resolve!: (v: unknown) => void
    get.mockReturnValue(new Promise((r) => (resolve = r)))
    const { result } = renderHook(() => useCategories(), { wrapper })
    expect(result.current).toBe(BUILTIN_CATEGORIES)
    resolve({ data: [...BUILTIN_CATEGORIES, bakery] })
    await waitFor(() => expect(result.current.map((c) => c.slug)).toContain('bakery'))
    expect(get).toHaveBeenCalledWith('/categories')
  })

  it('keeps the last good list when a later fetch fails (offline launch)', async () => {
    get.mockResolvedValueOnce({ data: [bakery] })
    const first = renderHook(() => useCategories(), { wrapper })
    await waitFor(() => expect(first.result.current).toEqual([bakery]))

    // A new client (a fresh launch) whose fetch fails: the cached list answers.
    get.mockRejectedValueOnce(new Error('offline'))
    const second = renderHook(() => useCategories(), { wrapper })
    expect(second.result.current).toEqual([bakery])
  })
})
