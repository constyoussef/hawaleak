import "server-only"
import type {
  AdminRiderListResponse,
  AdminTaskDetail,
  AdminTaskListResponse,
  AdminTaskResponse,
  RiderStatusValue,
} from "@hawaleak/types"
import { ApiError, apiFetch } from "./api"

/**
 * Whether the API has the RIDERS flag on (GET /health says so, like
 * `onlineClaims`). Any failure counts as off: the pages and nav stay hidden.
 */
export async function ridersEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.API_URL}/health`, { cache: "no-store" })
    if (!res.ok) return false
    return ((await res.json()) as { riders?: boolean }).riders === true
  } catch {
    return false
  }
}

export const RIDER_STATUS_FILTERS: Array<"all" | RiderStatusValue> = ["all", "ACTIVE", "PENDING", "SUSPENDED", "DELETED"]
export const TASK_STATUS_FILTERS = [
  "all", "SEARCHING_RIDER", "ASSIGNED", "AT_PICKUP", "PICKED_UP", "AT_DROPOFF",
  "DELIVERED", "FAILED", "RETURNED", "CANCELLED",
] as const

export function getRiders(status: string, page: number, pageSize = 20) {
  const q = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (status !== "all") q.set("status", status)
  return apiFetch<AdminRiderListResponse>(`/platform/riders?${q}`)
}

export function getTasks(f: { status: string; riderId?: string; from?: string; to?: string; page: number }, pageSize = 20) {
  const q = new URLSearchParams({ page: String(f.page), pageSize: String(pageSize) })
  if (f.status !== "all") q.set("status", f.status)
  if (f.riderId) q.set("riderId", f.riderId)
  if (f.from) q.set("from", f.from)
  if (f.to) q.set("to", f.to)
  return apiFetch<AdminTaskListResponse>(`/platform/delivery/tasks?${q}`)
}

export async function getTask(id: string): Promise<AdminTaskDetail | null> {
  try {
    return (await apiFetch<AdminTaskResponse>(`/platform/delivery/tasks/${encodeURIComponent(id)}`)).data
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null
    throw err
  }
}
