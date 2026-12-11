"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type { CreatePlanItemInput, UpdatePlanItemInput } from "@hawaleak/types"
import { ApiError, apiFetch, apiReason } from "@/lib/api"

/**
 * Plan checklist writes (ADMIN; the API re-checks the role and `plan.manage`).
 * Server actions: Next checks the request origin, and the staff token comes
 * from the session cookie in `apiFetch`, never from the browser. They return
 * the API's reason instead of throwing so it reaches the screen in production.
 */
export type PlanResult = { ok: true } | { ok: false; message: string | null }

async function send(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<PlanResult> {
  try {
    await apiFetch(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })
    revalidatePath("/[locale]/plans", "page")
    revalidatePath("/[locale]/dashboard", "page")
    return { ok: true }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && (err.status === 400 || err.status === 404)) {
      return { ok: false, message: apiReason(err) }
    }
    return { ok: false, message: null }
  }
}

const seg = encodeURIComponent

export async function createPlanItem(data: CreatePlanItemInput) {
  return send("/platform/plan", "POST", data)
}

export async function updatePlanItem(id: string, data: UpdatePlanItemInput) {
  return send(`/platform/plan/${seg(id)}`, "PATCH", data)
}

export async function deletePlanItem(id: string) {
  return send(`/platform/plan/${seg(id)}`, "DELETE")
}
