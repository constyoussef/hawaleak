"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type {
  PlatformTransferDetail,
  PlatformTransferList,
  PlatformTransferResponse,
} from "@hawaleak/types"
import { ApiError, apiFetch, apiReason } from "@/lib/api"
import { transferListPath, type TransferStatusFilter } from "@/lib/transfers"

/** Why a transfer call failed, so the UI can show a localized message. */
export type TransferErrorCode =
  | "TRANSFER_CLOSED"
  | "TRANSFER_CHANGED"
  | "OWNER_CHANGED"
  | "TRANSFER_OPEN"
  | "NO_OWNER"
  | "RECIPIENT_NOT_FOUND"
  | "RECIPIENT_INVALID"
  | "CONFLICT"
  | "INVALID"
  | "NOT_FOUND"
  | "UNKNOWN"

const KNOWN: string[] = [
  "TRANSFER_CLOSED",
  "TRANSFER_CHANGED",
  "OWNER_CHANGED",
  "TRANSFER_OPEN",
  "NO_OWNER",
  "RECIPIENT_NOT_FOUND",
  "RECIPIENT_INVALID",
]

export type TransferFail = { ok: false; code: TransferErrorCode; message: string | null }
export type TransferActionResult = { ok: true; detail: PlatformTransferDetail } | TransferFail

function fail(err: unknown): TransferFail {
  unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
  if (!(err instanceof ApiError)) return { ok: false, code: "UNKNOWN", message: null }
  let apiCode: string | undefined
  try {
    apiCode = (JSON.parse(err.message) as { code?: string }).code
  } catch {
    // not JSON
  }
  const message = apiReason(err)
  if (apiCode && KNOWN.includes(apiCode)) return { ok: false, code: apiCode as TransferErrorCode, message }
  if (err.status === 409) return { ok: false, code: "CONFLICT", message }
  if (err.status === 400 || err.status === 422) return { ok: false, code: "INVALID", message }
  if (err.status === 404) return { ok: false, code: "NOT_FOUND", message }
  return { ok: false, code: "UNKNOWN", message: null }
}

async function post(path: string, body: unknown): Promise<TransferActionResult> {
  try {
    const res = await apiFetch<PlatformTransferResponse>(path, { method: "POST", body: JSON.stringify(body) })
    revalidatePath("/[locale]/transfers", "layout")
    revalidatePath("/[locale]/reviews", "layout")
    return { ok: true, detail: res.data }
  } catch (err) {
    return fail(err)
  }
}

export async function decideTransfer(id: string, outcome: "COMPLETE" | "CANCEL", reason: string) {
  return post(`/platform/transfers/${encodeURIComponent(id)}/decide`, { outcome, reason: reason.trim() })
}

export async function cancelTransfer(id: string, reason: string) {
  return post(`/platform/transfers/${encodeURIComponent(id)}/cancel`, { reason: reason.trim() })
}

/** D7: the admin opens a transfer on the Owner's request. */
export async function openTransfer(input: {
  businessId: string
  toPhone: string
  previousOwnerStays: boolean
  reason: string
}) {
  return post("/platform/transfers", {
    businessId: input.businessId,
    toPhone: input.toPhone.trim(),
    previousOwnerStays: input.previousOwnerStays,
    reason: input.reason.trim(),
  })
}

/** "Load more" for the list. */
export async function loadMoreTransfers(
  status: TransferStatusFilter,
  cursor: string,
): Promise<{ ok: true; list: PlatformTransferList } | { ok: false }> {
  try {
    return { ok: true, list: await apiFetch<PlatformTransferList>(transferListPath(status, cursor)) }
  } catch (err) {
    unstable_rethrow(err)
    return { ok: false }
  }
}
