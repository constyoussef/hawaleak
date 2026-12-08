"use server"

import { revalidatePath } from "next/cache"
import { apiFetch } from "@/lib/api"

/** The API stores array-like fields as plain comma-separated strings. */
function normalizePayload(data: Record<string, unknown>): Record<string, unknown> {
  const ARRAY_FIELDS = ["services", "activities", "subscriptionSystems"] as const
  const result = { ...data }
  for (const field of ARRAY_FIELDS) {
    if (Array.isArray(result[field])) {
      result[field] = (result[field] as string[]).join(",")
    }
  }
  return result
}

function revalidateEntry(id?: string) {
  revalidatePath("/[locale]/entry", "layout")
  if (id) revalidatePath(`/[locale]/entry/places/${id}`, "page")
  revalidatePath("/[locale]/entry/qa", "page")
}

export async function createPlace(data: unknown) {
  const place = await apiFetch("/places", {
    method: "POST",
    body: JSON.stringify(normalizePayload(data as Record<string, unknown>)),
  })
  revalidateEntry()
  return place
}

export async function updatePlace(id: string, data: unknown) {
  const place = await apiFetch(`/places/${id}`, {
    method: "PATCH",
    body: JSON.stringify(normalizePayload(data as Record<string, unknown>)),
  })
  revalidateEntry(id)
  return place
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
