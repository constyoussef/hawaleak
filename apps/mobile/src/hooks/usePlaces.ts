import { useEffect, useState } from 'react'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import type { PlaceListResponse, PlacesInBoundsResponse, PlaceType, PublicPlace } from '@hawaleak/types'
import { api } from '@/lib/api'
import { bboxParam, isQueryable, isTooWide, roundBbox, type Bbox } from '@/lib/mapBounds'
import { useUserLocation } from './useUserLocation'

export const placeKeys = {
  all: ['places'] as const,
  nearby: (lat: number, lng: number, type?: PlaceType) => ['places', 'nearby', lat, lng, type ?? 'all'] as const,
  inBounds: (bbox: string) => ['places', 'in-bounds', bbox] as const,
  trending: (type?: PlaceType) => ['places', 'trending', type ?? 'all'] as const,
  detail: (id: string) => ['places', 'detail', id] as const,
}

/** Round to ~100 m so tiny GPS jitter doesn't refetch. */
const coarse = (n: number) => Math.round(n * 1000) / 1000

/**
 * Places around the user, nearest first. Without location (denied, off,
 * failing) it falls back to trending — never to invented data.
 */
export function useNearbyPlaces({ type, limit = 20, radiusKm = 15, enabled = true }: { type?: PlaceType; limit?: number; radiusKm?: number; enabled?: boolean } = {}) {
  const { location, resolved } = useUserLocation()
  const nearby = useQuery({
    queryKey: location ? placeKeys.nearby(coarse(location.lat), coarse(location.lng), type) : ['places', 'nearby', 'none'],
    enabled: !!location && enabled,
    queryFn: async () =>
      (
        await api.get<PlaceListResponse>('/places/nearby', {
          params: { lat: location!.lat, lng: location!.lng, type, limit, radiusKm },
        })
      ).data.items,
  })
  const trending = useTrendingPlaces({ type, limit, enabled: enabled && resolved && !location })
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

/** Quiet time after the map settles before a query goes out. */
export const IN_BOUNDS_DEBOUNCE_MS = 400
export const IN_BOUNDS_LIMIT = 200

/**
 * Places inside the map's visible rectangle (`GET /places/in-bounds`, BL1.6c).
 * `region` is what the map reports when it goes idle; the query follows it
 * after a short pause, keyed by a ~100 m rounded bbox. A view wider than the
 * API accepts sets `tooWide` and keeps the last results. Previous results stay
 * while a new rectangle loads.
 */
export function useInBoundsPlaces(region: Bbox | null) {
  const [box, setBox] = useState<Bbox | null>(null)
  const [tooWide, setTooWide] = useState(false)
  useEffect(() => {
    if (!region) return
    const t = setTimeout(() => {
      if (isTooWide(region)) {
        setTooWide(true)
        return
      }
      const rounded = roundBbox(region)
      if (!isQueryable(rounded)) return
      setTooWide(false)
      setBox((prev) => (prev && bboxParam(prev) === bboxParam(rounded) ? prev : rounded))
    }, IN_BOUNDS_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [region])

  const key = box ? bboxParam(box) : ''
  const query = useQuery({
    queryKey: placeKeys.inBounds(key),
    enabled: !!box,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<PlacesInBoundsResponse>('/places/in-bounds', { params: { bbox: key, limit: IN_BOUNDS_LIMIT } })).data,
  })
  return {
    places: query.data?.items ?? [],
    truncated: !tooWide && (query.data?.truncated ?? false),
    tooWide,
    isLoading: !!box && query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}
