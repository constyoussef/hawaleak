import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  OwnerHoursInput,
  OwnerPlace,
  OwnerPlaceUpdate,
  PracticeInput,
  StatusOverrideInput,
} from '@hawaleak/types'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/useAuthStore'
import { doctorKeys } from './useDoctors'
import { placeKeys } from './usePlaces'

/** Owner-mode data (owner token required). */
export const ownerKeys = {
  all: ['owner'] as const,
  places: ['owner', 'places'] as const,
  place: (id: string) => ['owner', 'places', id] as const,
}

const enc = encodeURIComponent

export function useOwnerPlaces() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery({
    queryKey: [...ownerKeys.places, 'list', userId],
    enabled: !!userId,
    queryFn: async () =>
      (await api.get<{ items: OwnerPlace[] }>('/owner/places')).data.items,
  })
}

export function useOwnerPlace(id: string | undefined) {
  return useQuery({
    queryKey: ownerKeys.place(id ?? ''),
    enabled: !!id,
    queryFn: async () =>
      (await api.get<OwnerPlace>(`/owner/places/${enc(id!)}`)).data,
  })
}

/** After any owner change: refresh owner data and what consumers see. */
function useRefresh() {
  const qc = useQueryClient()
  return (place?: OwnerPlace) => {
    if (place) qc.setQueryData(ownerKeys.place(place.id), place)
    qc.invalidateQueries({ queryKey: ownerKeys.all })
    qc.invalidateQueries({ queryKey: placeKeys.all }) // detail, nearby, trending, browse
    qc.invalidateQueries({ queryKey: doctorKeys.all })
    qc.invalidateQueries({ queryKey: ['area'] })
  }
}

export function useUpdateOwnerPlace(id: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (input: OwnerPlaceUpdate) =>
      (await api.patch<OwnerPlace>(`/owner/places/${enc(id)}`, input)).data,
    onSuccess: refresh,
  })
}

export function useSetOwnerHours(id: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (input: OwnerHoursInput) =>
      (await api.put<OwnerPlace>(`/owner/places/${enc(id)}/hours`, input)).data,
    onSuccess: refresh,
  })
}

export function useSetStatus(id: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (input: StatusOverrideInput) =>
      (await api.put<OwnerPlace>(`/owner/places/${enc(id)}/status`, input))
        .data,
    onSuccess: refresh,
  })
}

export function useSetOwnerPractice(placeId: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async ({
      doctorId,
      input,
    }: {
      doctorId: string
      input: PracticeInput
    }) =>
      api.put(`/owner/places/${enc(placeId)}/doctors/${enc(doctorId)}`, input),
    onSuccess: () => refresh(),
  })
}
