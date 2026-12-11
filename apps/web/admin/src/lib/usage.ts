import "server-only"
import type { UsageSummary } from "@hawaleak/types"
import { apiFetch } from "./api"

/** Usage totals for a Cairo day range, optionally one area (permission usage.view, ADMIN). */
export function getUsageSummary(q: { from: string; to: string; areaId?: string }) {
  const params = new URLSearchParams({ from: q.from, to: q.to })
  if (q.areaId) params.set("areaId", q.areaId)
  return apiFetch<UsageSummary>(`/usage/summary?${params}`)
}
