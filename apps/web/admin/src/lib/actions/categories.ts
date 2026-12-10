"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import { ApiError, apiFetch, apiReason } from "@/lib/api"

/**
 * Category and attribute writes (ADMIN; the API re-checks the role).
 * Like the place actions, these return the API's reason instead of throwing
 * so it reaches the form in production builds.
 */
export type CategoryResult = { ok: true; id: string } | { ok: false; message: string | null; conflict?: boolean }

async function send(path: string, method: "POST" | "PATCH", body: unknown): Promise<CategoryResult> {
  try {
    const res = await apiFetch<{ id: string }>(path, { method, body: JSON.stringify(body) })
    revalidatePath("/[locale]/categories", "layout")
    // Place forms and filters read categories too.
    revalidatePath("/[locale]/entry", "layout")
    return { ok: true, id: res.id }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && (err.status === 400 || err.status === 409)) {
      return { ok: false, message: apiReason(err), conflict: err.status === 409 }
    }
    return { ok: false, message: null }
  }
}

const seg = encodeURIComponent

export async function createCategory(data: Record<string, unknown>) {
  return send("/categories", "POST", data)
}

export async function updateCategory(id: string, data: Record<string, unknown>) {
  return send(`/categories/${seg(id)}`, "PATCH", data)
}

export async function addAttribute(categoryId: string, data: Record<string, unknown>) {
  return send(`/categories/${seg(categoryId)}/attributes`, "POST", data)
}

export async function updateAttribute(categoryId: string, attrId: string, data: Record<string, unknown>) {
  return send(`/categories/${seg(categoryId)}/attributes/${seg(attrId)}`, "PATCH", data)
}
