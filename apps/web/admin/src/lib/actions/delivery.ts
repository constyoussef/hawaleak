"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type {
  AdminRiderCredentialResponse,
  AdminRiderResponse,
  AdminRiderView,
  AdminTaskDetail,
  AdminTaskResponse,
} from "@hawaleak/types"
import { ApiError, apiFetch } from "@/lib/api"
import type { PlacesPage } from "@/lib/types/places"

export type DeliveryErrorCode =
  | "PHONE_IN_USE" | "TASK_NOT_ASSIGNABLE" | "TASK_CHANGED" | "TASK_FINISHED" | "TASK_NOT_FAILED"
  | "RIDER_NOT_AVAILABLE" | "RIDER_BUSY" | "INVALID" | "NOT_FOUND" | "UNKNOWN"
const KNOWN = ["PHONE_IN_USE", "TASK_NOT_ASSIGNABLE", "TASK_CHANGED", "TASK_FINISHED", "TASK_NOT_FAILED", "RIDER_NOT_AVAILABLE", "RIDER_BUSY"]

export type DeliveryResult<T> = { ok: true; data: T } | { ok: false; code: DeliveryErrorCode }

function fail(err: unknown): { ok: false; code: DeliveryErrorCode } {
  unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
  if (!(err instanceof ApiError)) return { ok: false, code: "UNKNOWN" }
  try {
    const code = (JSON.parse(err.message) as { code?: string }).code
    if (code && KNOWN.includes(code)) return { ok: false, code: code as DeliveryErrorCode }
  } catch {
    // not JSON
  }
  if (err.status === 400) return { ok: false, code: "INVALID" }
  if (err.status === 404) return { ok: false, code: "NOT_FOUND" }
  return { ok: false, code: "UNKNOWN" }
}

async function post<R>(path: string, body: unknown): Promise<DeliveryResult<R>> {
  try {
    const data = await apiFetch<R>(path, { method: "POST", body: JSON.stringify(body ?? {}) })
    revalidatePath("/[locale]/riders", "page")
    revalidatePath("/[locale]/delivery", "layout")
    return { ok: true, data }
  } catch (err) {
    return fail(err)
  }
}

const rider = (id: string, action: string) => `/platform/riders/${encodeURIComponent(id)}/${action}`
const task = (id: string, action: string) => `/platform/delivery/tasks/${encodeURIComponent(id)}/${action}`

export async function createRider(phone: string, displayName: string) {
  const res = await post<AdminRiderCredentialResponse>("/platform/riders", { phone: phone.trim(), displayName: displayName.trim() })
  return res.ok ? { ok: true as const, data: res.data.data } : res
}
export async function resetRiderPassword(id: string) {
  const res = await post<AdminRiderCredentialResponse>(rider(id, "reset-password"), {})
  return res.ok ? { ok: true as const, data: res.data.data } : res
}
export async function activateRider(id: string): Promise<DeliveryResult<AdminRiderView>> {
  const res = await post<AdminRiderResponse>(rider(id, "activate"), {})
  return res.ok ? { ok: true, data: res.data.data } : res
}
export async function suspendRider(id: string, reason: string): Promise<DeliveryResult<AdminRiderView>> {
  const res = await post<AdminRiderResponse>(rider(id, "suspend"), reason.trim() ? { reason: reason.trim() } : {})
  return res.ok ? { ok: true, data: res.data.data } : res
}

async function taskCall(path: string, body: unknown): Promise<DeliveryResult<AdminTaskDetail>> {
  const res = await post<AdminTaskResponse>(path, body)
  return res.ok ? { ok: true, data: res.data.data } : res
}
export async function createTask(input: { pickupPlaceId: string; dropoffLabel: string; dropoffLat: number; dropoffLng: number }) {
  return taskCall("/platform/delivery/tasks", input)
}
export async function assignTask(id: string, riderId: string) {
  return taskCall(task(id, "assign"), { riderId })
}
export async function cancelTask(id: string, reason: string) {
  return taskCall(task(id, "cancel"), { reason: reason.trim() })
}
export async function markTaskReturned(id: string, note: string) {
  return taskCall(task(id, "returned"), note.trim() ? { note: note.trim() } : {})
}

/** Place picker: the existing staff place search (GET /places?search=). */
export async function searchPlaces(term: string): Promise<{ id: string; name: string; nameAr: string | null }[]> {
  const q = term.trim()
  if (q.length < 2) return []
  try {
    const page = await apiFetch<PlacesPage>(`/places?search=${encodeURIComponent(q)}&pageSize=8`)
    return page.items.map((p) => ({ id: p.id, name: p.name, nameAr: (p as { nameAr?: string | null }).nameAr ?? null }))
  } catch (err) {
    unstable_rethrow(err)
    return []
  }
}

/** Active riders who are available, for the assign picker. */
export async function listAssignableRiders(): Promise<AdminRiderView[]> {
  try {
    const res = await apiFetch<{ items: AdminRiderView[] }>("/platform/riders?status=ACTIVE&available=true&pageSize=100")
    return res.items.filter((r) => !r.activeTaskId)
  } catch (err) {
    unstable_rethrow(err)
    return []
  }
}
