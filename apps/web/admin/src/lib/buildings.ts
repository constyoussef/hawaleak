import "server-only"
import { ApiError, apiFetch } from "./api"
import type { BuildingDetail, BuildingList } from "./types/buildings"

/** One building with entrances, floors, units and linked places; null when unknown. */
export async function getBuilding(id: string) {
  try {
    return await apiFetch<BuildingDetail>(`/buildings/${encodeURIComponent(id)}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export function getBuildings(query: URLSearchParams) {
  return apiFetch<BuildingList>(`/buildings?${query}`)
}
