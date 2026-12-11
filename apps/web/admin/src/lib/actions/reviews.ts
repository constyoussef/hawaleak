"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type {
  ClaimReviewDetail,
  ClaimReviewDetailResponse,
  ClaimReviewKind,
  ClaimReviewList,
} from "@hawaleak/types"
import { ApiError, apiFetch, apiReason } from "@/lib/api"
import { reviewListPath, type ReviewStatusFilter } from "@/lib/reviews"

/** Why a review call failed, so the UI can show a localized message. */
export type ReviewErrorCode =
  | "PHONE_CHECK_REQUIRED"
  | "TRANSFER_OPEN"
  | "ALREADY_OWNER"
  | "CONFLICT"
  | "INVALID"
  | "NOT_FOUND"
  | "UNKNOWN"

export type ReviewFail = { ok: false; code: ReviewErrorCode; message: string | null }
export type ReviewActionResult = { ok: true; detail: ClaimReviewDetail } | ReviewFail

function fail(err: unknown): ReviewFail {
  unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
  if (!(err instanceof ApiError)) return { ok: false, code: "UNKNOWN", message: null }
  let apiCode: string | undefined
  try {
    apiCode = (JSON.parse(err.message) as { code?: string }).code
  } catch {
    // not JSON
  }
  const message = apiReason(err)
  if (apiCode === "PHONE_CHECK_REQUIRED" || apiCode === "TRANSFER_OPEN" || apiCode === "ALREADY_OWNER") return { ok: false, code: apiCode, message }
  if (err.status === 409) return { ok: false, code: "CONFLICT", message }
  if (err.status === 400 || err.status === 422) return { ok: false, code: "INVALID", message }
  if (err.status === 404) return { ok: false, code: "NOT_FOUND", message }
  return { ok: false, code: "UNKNOWN", message: null }
}

async function post(id: string, action: string, body?: unknown): Promise<ReviewActionResult> {
  try {
    const res = await apiFetch<ClaimReviewDetailResponse>(`/platform/claims/${encodeURIComponent(id)}/${action}`, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    })
    revalidatePath("/[locale]/reviews", "layout")
    return { ok: true, detail: res.data }
  } catch (err) {
    return fail(err)
  }
}

export async function startReview(id: string) {
  return post(id, "start-review")
}

export async function requestMoreInfo(id: string, text: string) {
  return post(id, "more-info", { text })
}

export async function recordPhoneCheck(id: string, result: "CONFIRMED" | "NO_ANSWER" | "DENIED", note?: string) {
  return post(id, "phone-check", { result, ...(note?.trim() && { note: note.trim() }) })
}

export async function approveClaim(id: string, note?: string) {
  return post(id, "approve", note?.trim() ? { note: note.trim() } : {})
}

export async function rejectClaim(id: string, reason: string, duplicateOfPlaceId?: string) {
  return post(id, "reject", { reason: reason.trim(), ...(duplicateOfPlaceId?.trim() && { duplicateOfPlaceId: duplicateOfPlaceId.trim() }) })
}

/** "Load more" for the list. */
export async function loadMoreReviews(
  kind: ClaimReviewKind,
  status: ReviewStatusFilter,
  cursor: string,
): Promise<{ ok: true; list: ClaimReviewList } | { ok: false }> {
  try {
    return { ok: true, list: await apiFetch<ClaimReviewList>(reviewListPath(kind, status, cursor)) }
  } catch (err) {
    unstable_rethrow(err)
    return { ok: false }
  }
}

/**
 * A 5-minute signed photo URL. Every call is audited, so this runs only
 * when the officer clicks "Show photo".
 */
export async function getEvidenceUrl(id: string): Promise<{ ok: true; url: string; expiresIn: number } | { ok: false; code: ReviewErrorCode }> {
  try {
    const res = await apiFetch<{ data: { url: string; expiresIn: number } }>(`/platform/claims/${encodeURIComponent(id)}/evidence`)
    return { ok: true, url: res.data.url, expiresIn: res.data.expiresIn }
  } catch (err) {
    return { ok: false, code: fail(err).code }
  }
}
