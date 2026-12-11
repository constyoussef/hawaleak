/** Usage analytics (ADR-018, ADR-049): POST /usage/events, POST /usage/searches, GET /usage/summary. */

export const USAGE_KINDS = [
  "APP_OPEN",
  "PLACE_VIEW",
  "CALL",
  "WHATSAPP",
  "DIRECTIONS",
] as const
export type UsageKind = (typeof USAGE_KINDS)[number]

/** Kinds that are about one place: without a place the server drops them. */
export const USAGE_PLACE_KINDS: readonly UsageKind[] = [
  "PLACE_VIEW",
  "CALL",
  "WHATSAPP",
  "DIRECTIONS",
]

/** At most this many events in one request (more is a 400). */
export const USAGE_MAX_EVENTS_PER_REQUEST = 50
/** A stored search is cut to this many characters. */
export const USAGE_SEARCH_MAX_LENGTH = 60
/** The admin summary lists a term only when it was searched this many times. */
export const USAGE_MIN_TERM_COUNT = 3
/** The longest `from`..`to` range the summary accepts, in days. */
export const USAGE_SUMMARY_MAX_DAYS = 366

/** One event. The server uses its own clock; a bad item is dropped, the rest are kept. */
export interface UsageEventInput {
  kind: UsageKind
  /** Required for every kind except APP_OPEN. */
  placeId?: string
  /** Only used for APP_OPEN; a place's own area wins. */
  areaId?: string
}

/** POST /usage/events (public; answers 204 with no body). */
export interface UsageEventsRequest {
  /** Random UUID made on the phone; never a name, phone or position. */
  installId: string
  events: UsageEventInput[]
}

/**
 * POST /usage/searches (public; answers 204 with no body). There is no
 * install ID on purpose: the server does not accept one.
 */
export interface UsageSearchRequest {
  query: string
  resultCount: number
  areaId?: string
}

/** GET /usage/summary?from&to&areaId (ADMIN, admin app). Days are Cairo calendar days, YYYY-MM-DD. */
export interface UsageSummaryQuery {
  from?: string
  to?: string
  areaId?: string
}

export interface UsageDayTotals {
  day: string
  /** Events by kind; every kind is present (0 when none). */
  counts: Record<UsageKind, number>
  searches: number
  zeroResultSearches: number
  /** Distinct phones that day, from raw events; null when the day is older than raw retention (90 days). */
  uniqueInstalls: number | null
}

export interface UsageTopPlace {
  placeId: string
  name: string
  nameAr: string | null
  count: number
}

export interface UsageTopSearch {
  /** Normalized words. */
  words: string
  count: number
}

export interface UsageSummary {
  from: string
  to: string
  areaId: string | null
  days: UsageDayTotals[]
  /** Distinct phones over the part of the range where raw events still exist. */
  uniqueInstalls: {
    /** Null when no raw events exist in the range. */
    count: number | null
    /** First and last day the count covers (null with it). */
    from: string | null
    to: string | null
    /** True when the range reaches back past the raw data (older days only have totals). */
    partial: boolean
    note: string | null
  }
  topPlaces: {
    PLACE_VIEW: UsageTopPlace[]
    CALL: UsageTopPlace[]
    WHATSAPP: UsageTopPlace[]
    DIRECTIONS: UsageTopPlace[]
  }
  /** Terms searched at least `minTermCount` times, in the days raw searches still exist. */
  topSearches: UsageTopSearch[]
  topZeroResultSearches: UsageTopSearch[]
  minTermCount: number
  /** First day search words exist for (older words were deleted); null when there are none. */
  searchWordsFrom: string | null
}
