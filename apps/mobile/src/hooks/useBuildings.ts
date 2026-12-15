import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { BuildingCandidate, BuildingDetail, BuildingEntrance, BuildingFloor } from '@/lib/buildingLink'
import { MAIN_ENTRANCE_NOTE, findFloor, findUnit, type LinkChoice, linkBody } from '@/lib/buildingLink'
import type { FloorBody } from '@hawaleak/utils'
import type { GpsFix } from '@/lib/gpsFix'
import { placeKeys } from './usePlaces'
import { staffKeys } from './useStaffPlaces'

/** Staff building calls (BL1.5a). The routes need ADMIN or DATA_ENTRY. */
export const buildingKeys = {
  nearby: (lat: number, lng: number) => ['buildings', 'nearby', lat.toFixed(5), lng.toFixed(5)] as const,
  detail: (id: string) => ['buildings', 'detail', id] as const,
}

const enc = encodeURIComponent

export function useNearbyBuildings(lat: number | undefined, lng: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: buildingKeys.nearby(lat ?? 0, lng ?? 0),
    enabled: enabled && lat !== undefined && lng !== undefined,
    queryFn: async () =>
      (await api.get<{ items: BuildingCandidate[] }>('/buildings/nearby', { params: { lat, lng, radiusM: 50 } })).data.items,
  })
}

export function useBuildingDetail(id: string | undefined) {
  return useQuery({
    queryKey: buildingKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await api.get<BuildingDetail>(`/buildings/${enc(id!)}`)).data,
  })
}

/** A new building at the collector's position, with its main entrance at the same point (primary). */
export function useCreateBuilding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ fix, nameAr, confirmNew }: { fix: GpsFix; nameAr: string; confirmNew: boolean }) => {
      const pin = { lat: fix.lat, lng: fix.lng, accuracyM: Math.round(fix.accuracyM), fieldCollected: true }
      const building = (
        await api.post<BuildingDetail>('/buildings', {
          ...pin,
          ...(nameAr.trim() && { nameAr: nameAr.trim() }),
          ...(confirmNew && { confirmNew: true }),
        })
      ).data
      const entrance = (
        await api.post<BuildingEntrance>(`/buildings/${enc(building.id)}/entrances`, {
          ...pin,
          kind: 'MAIN',
          isPrimary: true,
          descriptionAr: MAIN_ENTRANCE_NOTE,
        })
      ).data
      return { building, entranceId: entrance.id }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['buildings'] }),
  })
}

export interface LinkInput {
  placeId: string
  building: BuildingDetail
  floor: FloorBody | null
  unitLabel: string
  /** An existing entrance, or "new" (a door at the collector's position). */
  entrance: { id: string } | 'new' | null
  fix?: GpsFix
  useBuildingPoint: boolean
}

/**
 * Link a place to its building: make the floor and unit if the building
 * lacks them (reusing the ones it has), add a new entrance if asked, then
 * one PATCH. The place's own point only moves with `useBuildingPoint`.
 */
export function useLinkPlace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: LinkInput) => {
      const { building } = input
      let floor: BuildingFloor | undefined
      if (input.floor) {
        floor =
          findFloor(building.floors, input.floor) ??
          (await api.post<BuildingFloor>(`/buildings/${enc(building.id)}/floors`, input.floor)).data
      }
      let unitId: string | undefined
      const label = input.unitLabel.trim()
      if (label && floor) {
        unitId =
          findUnit({ ...floor, units: floor.units ?? [] }, label)?.id ??
          (await api.post<{ id: string }>(`/buildings/${enc(building.id)}/floors/${enc(floor.id)}/units`, { label })).data.id
      }
      let entranceId: string | undefined
      if (input.entrance === 'new' && input.fix) {
        entranceId = (
          await api.post<BuildingEntrance>(`/buildings/${enc(building.id)}/entrances`, {
            lat: input.fix.lat,
            lng: input.fix.lng,
            accuracyM: Math.round(input.fix.accuracyM),
            fieldCollected: true,
            kind: 'MAIN',
          })
        ).data.id
      } else if (input.entrance && input.entrance !== 'new') entranceId = input.entrance.id
      const choice: LinkChoice = {
        buildingId: building.id,
        floorId: floor?.id,
        unitId,
        entranceId,
        useBuildingPoint: input.useBuildingPoint,
      }
      await api.patch(`/places/${enc(input.placeId)}`, linkBody(choice))
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['buildings'] })
      qc.invalidateQueries({ queryKey: staffKeys.mine })
      qc.invalidateQueries({ queryKey: placeKeys.all })
      qc.invalidateQueries({ queryKey: placeKeys.detail(vars.placeId) })
    },
  })
}
