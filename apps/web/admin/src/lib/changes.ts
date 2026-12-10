import 'server-only'
import type { PlaceChangeHistory, PlaceChangeList } from '@hawaleak/types'
import { apiFetch } from './api'

/** One place's change log, newest first (ADMIN). */
export function getPlaceChanges(placeId: string) {
  return apiFetch<PlaceChangeHistory>(
    `/places/${encodeURIComponent(placeId)}/changes`,
  )
}

/** Owner phone/WhatsApp changes waiting for an admin (ADMIN). */
export function getReviewQueue(page = 1, pageSize = 25) {
  return apiFetch<PlaceChangeList>(
    `/changes?needsReview=true&page=${page}&pageSize=${pageSize}`,
  )
}
