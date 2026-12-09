import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { api } from '@/lib/api'
import { useAreaStore } from '@/store/useAreaStore'
import { useArea, useAreaStartup } from '../useArea'

jest.mock('@/lib/api', () => ({ api: { get: jest.fn() } }))
const get = api.get as jest.Mock

let mockLocation: { lat: number; lng: number } | null = null
jest.mock('../useUserLocation', () => ({
  useUserLocation: () => ({ location: mockLocation, resolved: true }),
}))

const FAQOUS = {
  id: 'area_faqous',
  slug: 'faqous',
  slugAr: 'فاقوس',
  nameAr: 'فاقوس',
  nameEn: 'Faqous',
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
  launchedAt: null,
  categories: [{ slug: 'pharmacy', count: 3 }],
}
const ZAGAZIG = { ...FAQOUS, id: 'area_zagazig', slug: 'zagazig', nameAr: 'الزقازيق' }

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** Mount the launch decision and the current area together, like home does. */
const useHome = () => {
  useAreaStartup()
  return useArea()
}

describe('area startup (M1.3)', () => {
  beforeEach(() => {
    get.mockReset()
    mockLocation = null
    useAreaStore.setState({ slug: null, start: null })
  })

  it('resolves from GPS and selects the containing area', async () => {
    mockLocation = { lat: 30.59, lng: 31.5 }
    get.mockImplementation(async (url: string) =>
      url === '/areas'
        ? { data: [FAQOUS, ZAGAZIG] }
        : { data: { area: ZAGAZIG, inside: true, distanceKm: 0 } },
    )
    useAreaStore.setState({ slug: 'faqous' })
    const { result } = renderHook(useHome, { wrapper })
    await waitFor(() => expect(result.current.data?.slug).toBe('zagazig'))
    expect(get).toHaveBeenCalledWith('/areas/resolve', { params: { lat: 30.59, lng: 31.5 } })
    expect(useAreaStore.getState().slug).toBe('zagazig')
  })

  it('outside every area with nothing saved: no area, and the reason', async () => {
    mockLocation = { lat: 30.04, lng: 31.24 }
    get.mockImplementation(async (url: string) =>
      url === '/areas'
        ? { data: [FAQOUS] }
        : { data: { area: FAQOUS, inside: false, distanceKm: 70 } },
    )
    const { result } = renderHook(useHome, { wrapper })
    await waitFor(() => expect(result.current.start?.kind).toBe('outside'))
    expect(result.current.data).toBeUndefined()
    expect(result.current.isPending).toBe(false)
  })

  it('a failed resolve is treated like no position', async () => {
    mockLocation = { lat: 30.7, lng: 31.8 }
    get.mockImplementation(async (url: string) => {
      if (url === '/areas') return { data: [FAQOUS] }
      throw new Error('offline')
    })
    const { result } = renderHook(useHome, { wrapper })
    await waitFor(() => expect(result.current.data?.slug).toBe('faqous'))
  })

  it('decides once per run: a later pick is not overridden', async () => {
    get.mockResolvedValue({ data: [FAQOUS, ZAGAZIG] })
    const { result } = renderHook(useHome, { wrapper })
    await waitFor(() => expect(result.current.start).toEqual({ kind: 'pick' }))
    act(() => {
      useAreaStore.getState().choose('zagazig')
    })
    await waitFor(() => expect(result.current.data?.slug).toBe('zagazig'))
    expect(get).not.toHaveBeenCalledWith('/areas/resolve', expect.anything())
  })
})
