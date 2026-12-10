"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type { DoctorInput, PracticeInput } from "@hawaleak/types"
import { ApiError, apiFetch } from "@/lib/api"

export type DoctorActionResult = { ok: true } | { ok: false; error: string }

/** Pull the API's message out of a Nest error body, falling back to the status. */
function toError(err: unknown): DoctorActionResult {
  if (err instanceof ApiError) {
    try {
      const body = JSON.parse(err.message) as { message?: string | string[] }
      const msg = Array.isArray(body.message) ? body.message.join("; ") : body.message
      if (msg) return { ok: false, error: msg }
    } catch {
      // not JSON — fall through
    }
    return { ok: false, error: `HTTP ${err.status}` }
  }
  return { ok: false, error: "Unexpected error" }
}

function revalidateClinic(placeId: string) {
  revalidatePath(`/[locale]/entry/places/${placeId}`, "page")
}

async function run(placeId: string, fn: () => Promise<unknown>): Promise<DoctorActionResult> {
  try {
    await fn()
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    return toError(err)
  }
  revalidateClinic(placeId)
  return { ok: true }
}

export async function createDoctor(placeId: string, data: DoctorInput) {
  return run(placeId, () =>
    apiFetch("/doctors", { method: "POST", body: JSON.stringify(data) }),
  )
}

/** Doctor fields, then this clinic's practice (fee, booking, hours). */
export async function updateDoctor(
  placeId: string,
  id: string,
  doctor: Omit<DoctorInput, "practice" | "fieldCollected">,
  practice: PracticeInput,
) {
  return run(placeId, async () => {
    await apiFetch(`/doctors/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(doctor),
    })
    await apiFetch(
      `/doctors/${encodeURIComponent(id)}/practices/${encodeURIComponent(placeId)}`,
      { method: "PUT", body: JSON.stringify(practice) },
    )
  })
}

export async function removeDoctorFromClinic(placeId: string, id: string) {
  return run(placeId, () =>
    apiFetch(`/doctors/${encodeURIComponent(id)}/practices/${encodeURIComponent(placeId)}`, {
      method: "DELETE",
    }),
  )
}

/** ADMIN only — the API rejects DATA_ENTRY with 403. */
export async function deleteDoctor(placeId: string, id: string) {
  return run(placeId, () =>
    apiFetch(`/doctors/${encodeURIComponent(id)}`, { method: "DELETE" }),
  )
}

export async function verifyDoctor(placeId: string, id: string) {
  return run(placeId, () =>
    apiFetch(`/doctors/${encodeURIComponent(id)}/verify`, { method: "POST" }),
  )
}
