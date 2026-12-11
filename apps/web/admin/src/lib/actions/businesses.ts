"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type { PlatformBusinessDetail } from "@hawaleak/types"
import { ApiError, apiFetch, apiReason } from "@/lib/api"

export type BusinessAction = "suspend" | "lift" | "hide" | "unhide" | "archive" | "restore"

export type BusinessActionResult =
  | { ok: true; business: PlatformBusinessDetail }
  | { ok: false; code: "CONFLICT" | "INVALID" | "UNKNOWN"; message: string | null }

/**
 * Platform moderation of a business (ADMIN; the API re-checks). Every route
 * needs the business `version` the page last read: a stale one is a 409.
 */
export async function businessAction(
  businessId: string,
  action: BusinessAction,
  version: number,
  reason?: string,
): Promise<BusinessActionResult> {
  try {
    const res = await apiFetch<{ data: PlatformBusinessDetail }>(
      `/platform/businesses/${encodeURIComponent(businessId)}/${action}`,
      { method: "POST", body: JSON.stringify({ version, ...(reason?.trim() && { reason: reason.trim() }) }) },
    )
    revalidatePath("/[locale]/reviews", "layout")
    revalidatePath("/[locale]/entry/places", "layout")
    return { ok: true, business: res.data }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError) {
      if (err.status === 409) return { ok: false, code: "CONFLICT", message: apiReason(err) }
      if (err.status === 400 || err.status === 422) return { ok: false, code: "INVALID", message: apiReason(err) }
    }
    return { ok: false, code: "UNKNOWN", message: null }
  }
}
