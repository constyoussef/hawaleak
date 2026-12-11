import "server-only"
import type { PlanTargetsReport } from "@hawaleak/types"
import { apiFetch } from "./api"

/** Plan targets for one area, or the pilot area (permission usage.view, ADMIN). */
export function getPlanTargets(areaId?: string) {
  const params = new URLSearchParams()
  if (areaId) params.set("areaId", areaId)
  const qs = params.toString()
  return apiFetch<PlanTargetsReport>(`/platform/targets${qs ? `?${qs}` : ""}`)
}
