// Plan targets for the Week 13 review (docs/product/plan-3-months-faqous.md,
// "Targets (end of plan)"). Read by `GET /platform/targets` (ADMIN only).

/** Place types that have their own count; places with no legacy `type` are `other`. */
export const TARGETS_PLACE_TYPES = ['PHARMACY', 'CLINIC', 'RESTAURANT', 'CAFE', 'BARBERSHOP', 'GYM'] as const
export type TargetsPlaceType = (typeof TARGETS_PLACE_TYPES)[number]

export const TARGET_VERIFIED_PERCENT = 95
export const TARGET_CLAIMED_PERCENT = 30
export const TARGET_BETA_INSTALLS_MIN = 50
export const TARGET_BETA_INSTALLS_MAX = 100
export const TARGETS_WINDOW_DAYS = 30
export const TARGETS_COLLECTION_DAYS = 14
export const TARGET_WEEK_DEFAULT = 30
export const TARGET_WEEK_MIN = 1
export const TARGET_WEEK_MAX = 500

/** A share of the area's places, with its plan target. `percent` is null when there are no places. */
export interface TargetShare {
  count: number
  total: number
  percent: number | null
  targetPercent: number
  met: boolean
}

/** Field collection: places added per Cairo day and per collector (demo places excluded). */
export interface TargetsCollection {
  /** The current Cairo week, Saturday to Friday, as `YYYY-MM-DD` days (inclusive). */
  week: { from: string; to: string }
  /** Places created this week (so far). */
  addedThisWeek: number
  /** The last 14 Cairo days, oldest first, today last; days with nothing are 0. */
  byDay: { day: string; count: number }[]
  /** This week's places per collector, most first. `name` is a display name or the email's local part, never a full email or phone; null when no collector is recorded. */
  byPerson: { name: string | null; count: number }[]
  /** Places whose `verifiedAt` falls this week. */
  verifiedThisWeek: number
}

export interface PlanTargetsReport {
  areaId: string
  areaSlug: string
  generatedAt: string
  windowDays: number
  /** Collected places (demo places excluded). The plan has no known denominator for "~100% collected", so this is a count only. */
  places: {
    total: number
    byType: Record<TargetsPlaceType, number>
    /** Places whose category has no legacy type. */
    other: number
  }
  doctors: number
  /** Verified (verifiedAt set) with weekly hours entered and a phone. */
  verifiedHoursAndPhone: TargetShare
  /** Places whose business has an active OWNER membership. */
  claimed: TargetShare
  /** Changes made by owners in the window. */
  ownerUpdates: { changes: number; places: number }
  /** Beta usage in the window. Searches carry no install ID, so `actionsPer100Searches` is a ratio, not a funnel. */
  beta: {
    installs: number
    targetInstallsMin: number
    targetInstallsMax: number
    installsMet: boolean
    searches: number
    actions: { CALL: number; WHATSAPP: number; DIRECTIONS: number; total: number }
    actionsPer100Searches: number | null
  }
  collection: TargetsCollection
}
