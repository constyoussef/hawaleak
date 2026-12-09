import "server-only"
import type { AreaCoverage, StaffArea } from "@hawaleak/types"
import { apiFetch } from "./api"

/** Every area, COLLECTING included, with status and place counts (staff token). */
export function getAreas() {
  return apiFetch<StaffArea[]>("/areas")
}

/** Per-category coverage of one area (ADMIN). */
export function getAreaCoverage(id: string) {
  return apiFetch<AreaCoverage>(`/areas/${encodeURIComponent(id)}/coverage`)
}

/** Places in an area, from its per-category counts. */
export const placeTotal = (area: Pick<StaffArea, "categories">) =>
  area.categories.reduce((sum, c) => sum + c.count, 0)
