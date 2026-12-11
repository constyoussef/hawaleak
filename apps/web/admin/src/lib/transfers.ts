import 'server-only'
import type {
  PlatformTransferDetail,
  PlatformTransferList,
  PlatformTransferResponse,
  TransferStatus,
} from '@hawaleak/types'
import { ApiError, apiFetch } from './api'

/** The filter offers "open" (the API default: REQUESTED, ACCEPTED, DISPUTED) and each status. */
export type TransferStatusFilter = 'open' | TransferStatus
export const TRANSFER_STATUS_FILTERS: TransferStatusFilter[] = [
  'open',
  'REQUESTED',
  'ACCEPTED',
  'DISPUTED',
  'COMPLETED',
  'CANCELLED',
]

export function transferListPath(
  status: TransferStatusFilter,
  cursor?: string | null,
  limit = 25,
) {
  const q = new URLSearchParams({ limit: String(limit) })
  if (status !== 'open') q.set('status', status)
  if (cursor) q.set('cursor', cursor)
  return `/platform/transfers?${q}`
}

export function getTransferList(status: TransferStatusFilter, cursor?: string | null) {
  return apiFetch<PlatformTransferList>(transferListPath(status, cursor))
}

/** Disputed transfers waiting for a decision, for the nav badge; 0 when the call fails. */
export async function getDisputedCount() {
  try {
    const res = await apiFetch<PlatformTransferList>(
      transferListPath('DISPUTED', null, 100),
    )
    return res.data.length
  } catch {
    return 0
  }
}

export async function getTransferDetail(id: string): Promise<PlatformTransferDetail | null> {
  try {
    return (
      await apiFetch<PlatformTransferResponse>(
        `/platform/transfers/${encodeURIComponent(id)}`,
      )
    ).data
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null
    throw err
  }
}
