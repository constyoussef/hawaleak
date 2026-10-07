import { useInfiniteQuery } from '@tanstack/react-query'
import type { ReelsPageResponse } from '@hawaleak/types'
import { api } from '@/lib/api'
import { useUserLocation } from './useUserLocation'

/** Reels: places that have a video, newest first, 10 per page. */
export function useReels() {
  const { location, resolved } = useUserLocation()
  return useInfiniteQuery({
    queryKey: ['reels', location ? 'located' : 'anywhere'],
    // Wait for the location decision so distances don't pop in on page 2.
    enabled: resolved,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<ReelsPageResponse>('/places/reels', {
          params: { page: pageParam, pageSize: 10, lat: location?.lat, lng: location?.lng },
        })
      ).data,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  })
}
