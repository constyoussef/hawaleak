import 'server-only'
import type {
  ClaimReviewCounts,
  ClaimReviewDetailResponse,
  ClaimReviewKind,
  ClaimReviewList,
  ClaimStatus,
  PlatformBusinessDetail,
} from '@hawaleak/types'
import { ApiError, apiFetch } from './api'

/** The statuses the filter offers; "open" is the API default (no `status`). */
export type ReviewStatusFilter = 'open' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
export const REVIEW_STATUS_FILTERS: ReviewStatusFilter[] = [
  'open',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
]

export function reviewListPath(
  kind: ClaimReviewKind,
  status: ReviewStatusFilter,
  cursor?: string | null,
) {
  const q = new URLSearchParams({ kind, limit: '25' })
  if (status !== 'open') q.set('status', status satisfies ClaimStatus)
  if (cursor) q.set('cursor', cursor)
  return `/platform/claims?${q}`
}

export function getReviewList(
  kind: ClaimReviewKind,
  status: ReviewStatusFilter,
  cursor?: string | null,
) {
  return apiFetch<ClaimReviewList>(reviewListPath(kind, status, cursor))
}

/** Open items per queue; null when the call fails (the badge just hides). */
export async function getReviewCounts() {
  try {
    return (await apiFetch<ClaimReviewCounts>('/platform/claims/counts')).data
  } catch {
    return null
  }
}

export async function getReviewDetail(id: string) {
  try {
    return (
      await apiFetch<ClaimReviewDetailResponse>(
        `/platform/claims/${encodeURIComponent(id)}`,
      )
    ).data
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400))
      return null
    throw err
  }
}

export async function getPlatformBusiness(id: string) {
  try {
    return (
      await apiFetch<{ data: PlatformBusinessDetail }>(
        `/platform/businesses/${encodeURIComponent(id)}`,
      )
    ).data
  } catch {
    return null
  }
}
