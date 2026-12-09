import { useInfiniteQuery } from '@tanstack/react-query'
import type { BrowseQuery, BrowseResponse } from '@hawaleak/types'
import { api } from '@/lib/api'
import { useAreaSlug } from './useArea'
import { useUserLocation } from './useUserLocation'

export type BrowseParams = Omit<BrowseQuery, 'lat' | 'lng' | 'page' | 'area'> & {
  /** Filterable category fields: key -> value (sent as `attr.<key>`; BOOL as "true"). */
  attrs?: Record<string, string>
}

/** Round to ~100 m so tiny GPS jitter doesn't refetch. */
const coarse = (n: number) => Math.round(n * 1000) / 1000

/**
 * The one list source: open-first, then nearest (or best rated). Sends the
 * user's position when known and waits for the location decision before the
 * first fetch so results don't reorder. Booleans are sent only when on.
 */
export function useBrowse(params: BrowseParams = {}, { enabled = true }: { enabled?: boolean } = {}) {
  const { location, resolved } = useUserLocation()
  // The selected area (M1.3); without one the API uses its default.
  const area = useAreaSlug()
  const { type, category, attrs, openNow, delivery, open24h, q, pageSize = 20 } = params
  const attrParams = Object.fromEntries(
    Object.entries(attrs ?? {}).map(([key, value]) => [`attr.${key}`, value]),
  )
  const lat = location ? coarse(location.lat) : undefined
  const lng = location ? coarse(location.lng) : undefined

  return useInfiniteQuery({
    queryKey: ['places', 'browse', { area, type, category, attrs: attrParams, openNow: !!openNow, delivery: !!delivery, open24h: !!open24h, q, pageSize, lat, lng }],
    enabled: enabled && resolved,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<BrowseResponse>('/places/browse', {
          params: {
            area,
            type,
            category,
            ...attrParams,
            lat,
            lng,
            openNow: openNow ? true : undefined,
            delivery: delivery ? true : undefined,
            open24h: open24h ? true : undefined,
            q: q || undefined,
            page: pageParam,
            pageSize,
          },
        })
      ).data,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  })
}

/** Flatten the loaded pages. `usedLocation` comes from the first page. */
export function flattenBrowse(data: { pages: BrowseResponse[] } | undefined) {
  return {
    items: data?.pages.flatMap((p) => p.items) ?? [],
    usedLocation: data?.pages[0]?.usedLocation ?? false,
    total: data?.pages[0]?.total ?? 0,
  }
}
