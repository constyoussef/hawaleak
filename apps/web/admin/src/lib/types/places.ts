import type { EntryStatus, Place } from '@hawaleak/types'

/** Fields the entry tables read, on top of the shared Place type. */
export type PlaceListItem = Pick<
  Place,
  'id' | 'name' | 'type' | 'createdAt'
> & {
  nameAr?: string | null
  district?: string | null
  phone?: string | null
  entryStatus: EntryStatus
}

/** GET /places — legacy paginated shape (items, not data) consumed by mobile too. */
export interface PlacesPage {
  items: PlaceListItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface EntryStats {
  total: number
  complete: number
  inProgress: number
  needsReview: number
}

export type { QaIssue, QaListResponse, QaSummary } from '@hawaleak/types'
