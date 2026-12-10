'use server'

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from 'next/cache'
import { ApiError, apiFetch, apiReason } from '@/lib/api'

/**
 * Change log actions (ADMIN; the API re-checks the role). They return the
 * API's reason instead of throwing so it reaches the screen in production.
 */
export type ChangeResult =
  | { ok: true }
  | { ok: false; message: string | null; conflict?: boolean }

async function post(path: string): Promise<ChangeResult> {
  try {
    await apiFetch(path, { method: 'POST' })
    revalidatePath('/[locale]/changes', 'page')
    revalidatePath('/[locale]/entry/places/[id]', 'layout')
    return { ok: true }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && (err.status === 400 || err.status === 409)) {
      return {
        ok: false,
        message: apiReason(err),
        conflict: err.status === 409,
      }
    }
    return { ok: false, message: null }
  }
}

/** Put the field back to the change's old value. */
export async function revertChange(id: string) {
  return post(`/changes/${encodeURIComponent(id)}/revert`)
}

/** Mark a change as reviewed; the place stays as it is. */
export async function ackChange(id: string) {
  return post(`/changes/${encodeURIComponent(id)}/ack`)
}
