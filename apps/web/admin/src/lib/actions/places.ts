"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import { ApiError, apiFetch, apiReason } from "@/lib/api"

/**
 * Save outcome. Server actions return it instead of throwing: Next replaces
 * thrown messages with a generic one in production, and the API's 400 text
 * ("Attribute \"x\" must be one of its options") is what staff need to see.
 */
export type SaveResult = { ok: true; id: string } | { ok: false; message: string | null; code?: string }

/** The API's machine-readable `code` (BL1.5 building-link errors), when the 400 has one. */
function apiCode(err: ApiError): string | undefined {
  try {
    const code = (JSON.parse(err.message) as { code?: unknown }).code
    return typeof code === "string" ? code : undefined
  } catch {
    return undefined
  }
}

async function save(path: string, method: "POST" | "PATCH", data: unknown): Promise<SaveResult> {
  try {
    const place = await apiFetch<{ id: string }>(path, { method, body: JSON.stringify(data) })
    return { ok: true, id: place.id }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && err.status === 400) return { ok: false, message: apiReason(err), code: apiCode(err) }
    return { ok: false, message: null }
  }
}


function revalidateEntry(id?: string) {
  revalidatePath("/[locale]/entry", "layout")
  if (id) revalidatePath(`/[locale]/entry/places/${id}`, "page")
  revalidatePath("/[locale]/entry/qa", "page")
}

export async function createPlace(data: unknown): Promise<SaveResult> {
  const result = await save("/places", "POST", data)
  if (result.ok) revalidateEntry()
  return result
}

export async function updatePlace(id: string, data: unknown): Promise<SaveResult> {
  const result = await save(`/places/${encodeURIComponent(id)}`, "PATCH", data)
  if (result.ok) revalidateEntry(id)
  return result
}

/** ADMIN only — the API rejects DATA_ENTRY with 403. */
export async function deletePlace(id: string) {
  const place = await apiFetch(`/places/${id}`, { method: "DELETE" })
  revalidateEntry()
  return place
}

/** Stamp a place as verified (staff). Refreshes the QA lists and counts. */
export async function verifyPlace(id: string) {
  const place = await apiFetch(`/places/${id}/verify`, { method: "POST" })
  revalidateEntry(id)
  return place
}
