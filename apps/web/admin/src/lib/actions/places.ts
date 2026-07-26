"use server"

import { revalidatePath } from "next/cache"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"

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

export async function createPlace(data: unknown) {
  const payload = normalizePayload(data as Record<string, unknown>)
  const res = await fetch(`${API_URL}/places`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const errorText = await res.text()
    throw new Error(`Failed to create place: ${errorText}`)
  }

  revalidatePath("/dashboard/places")
  revalidatePath("/dashboard")
  return res.json()
}

export async function updatePlace(id: string, data: unknown) {
  const payload = normalizePayload(data as Record<string, unknown>)
  const res = await fetch(`${API_URL}/places/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const errorText = await res.text()
    throw new Error(`Failed to update place: ${errorText}`)
  }

  revalidatePath("/dashboard/places")
  revalidatePath(`/dashboard/places/${id}`)
  revalidatePath("/dashboard")
  return res.json()
}

export async function deletePlace(id: string) {
  const res = await fetch(`${API_URL}/places/${id}`, {
    method: "DELETE",
  })

  if (!res.ok) {
    const errorText = await res.text()
    throw new Error(`Failed to delete place: ${errorText}`)
  }

  revalidatePath("/dashboard/places")
  revalidatePath("/dashboard")
  return res.json()
}
