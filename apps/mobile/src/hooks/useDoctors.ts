import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type {
  DoctorInput,
  DoctorListQuery,
  DoctorListResponse,
  PracticeInput,
  PublicDoctor,
} from '@hawaleak/types'
import { api } from '@/lib/api'
import { useAreaSlug } from './useArea'
import { useUserLocation } from './useUserLocation'

export type DoctorParams = Omit<DoctorListQuery, 'lat' | 'lng' | 'page' | 'area'>

export const doctorKeys = {
  all: ['doctors'] as const,
  detail: (id: string) => ['doctors', 'detail', id] as const,
}

/** Round to ~100 m so tiny GPS jitter doesn't refetch. */
const coarse = (n: number) => Math.round(n * 1000) / 1000

/**
 * Doctors, seeing-now first then nearest (or by name). Same location
 * handling as `useBrowse`: waits for the decision, sends booleans only when on.
 */
export function useDoctors(
  params: DoctorParams = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  const { location, resolved } = useUserLocation()
  const { specialty, today, q, placeId, pageSize = 20 } = params
  // The selected area (M1.3). One clinic's doctors are listed in the
  // clinic's own area, so `placeId` lists don't send it.
  const selected = useAreaSlug()
  const area = placeId ? undefined : selected
  const lat = location ? coarse(location.lat) : undefined
  const lng = location ? coarse(location.lng) : undefined

  return useInfiniteQuery({
    queryKey: [
      ...doctorKeys.all,
      'list',
      { area, specialty, today: !!today, q, placeId, pageSize, lat, lng },
    ],
    enabled: enabled && resolved,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<DoctorListResponse>('/doctors', {
          params: {
            area,
            specialty,
            today: today ? true : undefined,
            q: q || undefined,
            placeId,
            lat,
            lng,
            page: pageParam,
            pageSize,
          },
        })
      ).data,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  })
}

/** Flatten the loaded pages. */
export function flattenDoctors(
  data: { pages: DoctorListResponse[] } | undefined,
) {
  return {
    items: data?.pages.flatMap((p) => p.items) ?? [],
    usedLocation: data?.pages[0]?.usedLocation ?? false,
    total: data?.pages[0]?.total ?? 0,
  }
}

export function useDoctor(id: string | undefined) {
  return useQuery({
    queryKey: doctorKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () =>
      (await api.get<PublicDoctor>(`/doctors/${encodeURIComponent(id!)}`)).data,
  })
}

/** Staff: create a doctor at a clinic, or edit the doctor then the clinic practice. */
export function useSaveDoctor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (
      args:
        | { create: DoctorInput }
        | {
            doctorId: string
            placeId: string
            doctor: Pick<DoctorInput, 'name' | 'nameAr' | 'title' | 'specialty'>
            practice: PracticeInput
          },
    ) => {
      if ('create' in args) {
        return (await api.post<PublicDoctor>('/doctors', args.create)).data
      }
      const id = encodeURIComponent(args.doctorId)
      await api.patch(`/doctors/${id}`, args.doctor)
      await api.put(
        `/doctors/${id}/practices/${encodeURIComponent(args.placeId)}`,
        args.practice,
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: doctorKeys.all }),
  })
}

/** Staff: take a doctor off a clinic. */
export function useRemovePractice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ doctorId, placeId }: { doctorId: string; placeId: string }) =>
      api.delete(
        `/doctors/${encodeURIComponent(doctorId)}/practices/${encodeURIComponent(placeId)}`,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: doctorKeys.all }),
  })
}
