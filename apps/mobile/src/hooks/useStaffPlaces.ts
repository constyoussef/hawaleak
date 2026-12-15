import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FieldPlaceInput, PlaceListResponse, PublicPlace } from '@hawaleak/types'
import { api } from '@/lib/api'
import { placeKeys } from './usePlaces'

/** Field-tool data: my recent entries, create and edit (staff token required). */
export const staffKeys = { mine: ['staff', 'mine'] as const }

export function useMyPlaces() {
  return useQuery({
    queryKey: staffKeys.mine,
    queryFn: async () => (await api.get<PlaceListResponse>('/places/mine')).data.items,
  })
}

/**
 * `fieldCollected` makes the server record a pin as FIELD_GPS, and only
 * with `accuracyM`: a new place always carries it (collector attribution),
 * an edit only when it brings a fresh GPS fix.
 */
export function withFieldFlag(input: FieldPlaceInput, creating: boolean): FieldPlaceInput {
  return creating || input.accuracyM !== undefined ? { ...input, fieldCollected: true } : input
}

export function useSavePlaceEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: FieldPlaceInput }) =>
      id
        ? (await api.patch<PublicPlace>(`/places/${encodeURIComponent(id)}`, withFieldFlag(input, false))).data
        : (await api.post<PublicPlace>('/places', withFieldFlag(input, true))).data,
    onSuccess: (place) => {
      qc.invalidateQueries({ queryKey: staffKeys.mine })
      qc.invalidateQueries({ queryKey: placeKeys.all })
      qc.setQueryData(placeKeys.detail(place.id), place)
    },
  })
}

/** Places of the same type within ~50 m — likely duplicates of what I'm adding. */
/** Places of the same category within ~50 m (category slug). */
export function useNearbyDuplicates(lat?: number, lng?: number, category?: string) {
  return useQuery({
    queryKey: ['staff', 'dupes', lat, lng, category],
    enabled: lat !== undefined && lng !== undefined && !!category,
    queryFn: async () =>
      (
        await api.get<PlaceListResponse>('/places/nearby', {
          params: { lat, lng, category, radiusKm: 0.1, limit: 5 },
        })
      ).data.items.filter((p) => (p.distanceKm ?? 0) <= 0.05),
  })
}
