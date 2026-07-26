"use server"

import { revalidatePath } from "next/cache"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"

export async function createPlace(data: unknown) {
  const res = await fetch(`${API_URL}/places`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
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
  const res = await fetch(`${API_URL}/places/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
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
