// The plan checklist (admin `/plan`): `GET/POST/PATCH/DELETE /platform/plan` (ADMIN only).

/** Sections in display order. */
export const PLAN_SECTIONS = ['FIELD', 'OWNERS', 'BETA', 'QUALITY', 'RESEARCH', 'REVIEW', 'SETUP', 'BUSINESS'] as const
export type PlanSection = (typeof PLAN_SECTIONS)[number]

export const PLAN_ITEM_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const
export type PlanItemStatus = (typeof PLAN_ITEM_STATUSES)[number]

/** A live figure from the plan-targets report that an item is measured by. */
export const PLAN_METRICS = ['PLACES_COLLECTED', 'VERIFIED_HOURS_PHONE_PCT', 'CLAIMED_PCT', 'BETA_INSTALLS', 'ADDED_THIS_WEEK'] as const
export type PlanMetric = (typeof PLAN_METRICS)[number]

export const PLAN_TITLE_MAX = 200
export const PLAN_OWNER_MAX = 80
export const PLAN_NOTE_MAX = 2000

/** The live value of an item's metric. `target` is null when the plan sets none (a plain count). */
export interface PlanMetricValue {
  metric: PlanMetric
  /** A count, or a percentage (0..100) for the `*_PCT` metrics; null when there is no data yet. */
  value: number | null
  unit: 'count' | 'percent'
  target: number | null
}

export interface PlanItem {
  id: string
  section: PlanSection
  titleAr: string
  titleEn: string
  owner: string | null
  /** `YYYY-MM-DD` or null. */
  dueDate: string | null
  status: PlanItemStatus
  note: string | null
  metric: PlanMetric | null
  sortOrder: number
  doneAt: string | null
  updatedById: string | null
  createdAt: string
  updatedAt: string
  /** Live value for items with a `metric`; null otherwise or when the report is unavailable. */
  metricValue: PlanMetricValue | null
}

export interface PlanSummary {
  total: number
  done: number
  inProgress: number
  /** Due before today (Cairo) and not DONE. */
  overdue: number
}

export interface PlanChecklist {
  /** Today's Cairo day, `YYYY-MM-DD`, used for `overdue`. */
  today: string
  items: PlanItem[]
  summary: PlanSummary
}

export interface CreatePlanItemInput {
  section: PlanSection
  titleAr: string
  titleEn: string
  owner?: string | null
  dueDate?: string | null
  note?: string | null
  metric?: PlanMetric | null
}

export interface UpdatePlanItemInput {
  status?: PlanItemStatus
  titleAr?: string
  titleEn?: string
  owner?: string | null
  dueDate?: string | null
  note?: string | null
  sortOrder?: number
}
