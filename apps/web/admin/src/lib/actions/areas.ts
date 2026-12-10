"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import { ApiError, apiFetch, apiReason } from "@/lib/api"

/**
 * Area writes (ADMIN; the API re-checks the role). Like the category
 * actions, these return the API's reason instead of throwing so it reaches
 * the form in production builds.
 */
export type AreaResult = { ok: true; id: string } | { ok: false; message: string | null; conflict?: boolean }

async function send(path: string, method: "POST" | "PATCH", body: unknown): Promise<AreaResult> {
  try {
    const res = await apiFetch<{ id: string }>(path, { method, body: JSON.stringify(body) })
    revalidatePath("/[locale]/areas", "layout")
    return { ok: true, id: res.id }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && (err.status === 400 || err.status === 409)) {
      return { ok: false, message: apiReason(err), conflict: err.status === 409 }
    }
    return { ok: false, message: null }
  }
}

export async function createArea(data: Record<string, unknown>) {
  return send("/areas", "POST", data)
}

export async function updateArea(id: string, data: Record<string, unknown>) {
  return send(`/areas/${encodeURIComponent(id)}`, "PATCH", data)
}
