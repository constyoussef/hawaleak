"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import type { PlaceOwnerSummary } from "@hawaleak/types"
import { ApiError, apiFetch } from "@/lib/api"

export type ClaimCodeResult =
  | { ok: true; code: string; expiresAt: string }
  | { ok: false; error: string }

/**
 * Issue a one-time claim code. The plain code goes straight back to the
 * calling client component and is never stored, logged or cached here.
 */
export async function issueClaimCode(placeId: string): Promise<ClaimCodeResult> {
  try {
    const res = await apiFetch<{ data: { code: string; expiresAt: string } }>(
      `/places/${encodeURIComponent(placeId)}/claim-code`,
      { method: "POST" },
    )
    // Deliberately no revalidatePath: it would re-render the page with the
    // code still in client state, which is fine, but nothing server-side
    // changes until the owner redeems the card.
    return { ok: true, code: res.data.code, expiresAt: res.data.expiresAt }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError) return { ok: false, error: `HTTP ${err.status}` }
    return { ok: false, error: "Unexpected error" }
  }
}

export type RemoveOwnerResult =
  | { ok: true; owners: PlaceOwnerSummary[] }
  | { ok: false; error: string }

/** ADMIN: remove one co-owner; the API returns the remaining owners. */
export async function removePlaceOwner(
  placeId: string,
  userId: string,
): Promise<RemoveOwnerResult> {
  try {
    const owners = await apiFetch<PlaceOwnerSummary[]>(
      `/places/${encodeURIComponent(placeId)}/owners/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    )
    revalidatePath(`/entry/places/${placeId}`)
    return { ok: true, owners }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError) return { ok: false, error: `HTTP ${err.status}` }
    return { ok: false, error: "Unexpected error" }
  }
}
