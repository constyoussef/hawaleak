import { useQueries, useQuery } from '@tanstack/react-query'
import type { PlaceListResponse, PlaceType, PublicPlace } from '@hawaleak/types'
import { api } from '@/lib/api'
import { useUserLocation } from './useUserLocation'

export const placeKeys = {
  all: ['places'] as const,
  nearby: (lat: number, lng: number, type?: PlaceType) => ['places', 'nearby', lat, lng, type ?? 'all'] as const,
  trending: (type?: PlaceType) => ['places', 'trending', type ?? 'all'] as const,
  detail: (id: string) => ['places', 'detail', id] as const,
}

/** Round to ~100 m so tiny GPS jitter doesn't refetch. */
const coarse = (n: number) => Math.round(n * 1000) / 1000

/**
 * Places around the user, nearest first. Without location (denied, off,
 * failing) it falls back to trending — never to invented data.
 */
export function useNearbyPlaces({ type, limit = 20, radiusKm = 15 }: { type?: PlaceType; limit?: number; radiusKm?: number } = {}) {
  const { location, resolved } = useUserLocation()
  const nearby = useQuery({
    queryKey: location ? placeKeys.nearby(coarse(location.lat), coarse(location.lng), type) : ['places', 'nearby', 'none'],
    enabled: !!location,
    queryFn: async () =>
      (
        await api.get<PlaceListResponse>('/places/nearby', {
          params: { lat: location!.lat, lng: location!.lng, type, limit, radiusKm },
        })
      ).data.items,
  })
  const trending = useTrendingPlaces({ type, limit, enabled: resolved && !location })
  const usingNearby = !!location

  return {
    places: (usingNearby ? nearby.data : trending.data) ?? [],
    /** True while the location or the list is still loading. */
    isLoading: !resolved || (usingNearby ? nearby.isLoading : trending.isLoading),
    isError: usingNearby ? nearby.isError : trending.isError,
    refetch: usingNearby ? nearby.refetch : trending.refetch,
    hasLocation: usingNearby,
  }
}

export function useTrendingPlaces({ type, limit = 10, enabled = true }: { type?: PlaceType; limit?: number; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: placeKeys.trending(type),
    enabled,
    queryFn: async () => (await api.get<PlaceListResponse>('/places/trending', { params: { type, limit } })).data.items,
  })
}

export function usePlace(id: string | undefined) {
  return useQuery({
    queryKey: placeKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await api.get<PublicPlace>(`/places/${encodeURIComponent(id!)}`)).data,
  })
}

/** Several places by id (the Saved tab). Ids that 404 (deleted places) are skipped. */
export function usePlacesByIds(ids: string[]) {
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: placeKeys.detail(id),
      queryFn: async () => (await api.get<PublicPlace>(`/places/${encodeURIComponent(id)}`)).data,
      retry: false,
    })),
  })
  return {
    places: results.flatMap((r) => (r.data ? [r.data] : [])),
    isLoading: results.some((r) => r.isLoading),
    isError: results.length > 0 && results.every((r) => r.isError),
    refetch: () => results.forEach((r) => r.refetch()),
  }
}
