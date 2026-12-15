/**
 * Managed areas (M1.3, ADR-015/016/032). A COLLECTING area is being
 * surveyed and only staff see it; LIVE is open to everyone.
 */
export type AreaStatus = "COLLECTING" | "LIVE"

/** An area as the public API returns it (GET /areas, /areas/resolve). */
export interface Area {
  id: string
  /** Latin, unique, never changes; `?area=` uses it. */
  slug: string
  slugAr: string
  nameAr: string
  nameEn: string
  /** Optional administrative names (BL1.4): null when unset, absent from older API versions. */
  governorateAr?: string | null
  governorateEn?: string | null
  cityAr?: string | null
  cityEn?: string | null
  lat: number
  lng: number
  radiusKm: number
  /** First time the area went LIVE (ISO), or null. */
  launchedAt: string | null
}

/** GET /areas item: place counts per category slug. */
export interface AreaWithCounts extends Area {
  categories: { slug: string; count: number }[]
}

/** GET /areas item with a staff token: every area, with status and order. */
export interface StaffArea extends AreaWithCounts {
  status: AreaStatus
  sort: number
}

/** GET /areas/resolve?lat&lng. Outside, `distanceKm` is to the nearest area's edge. */
export interface AreaResolution {
  area: Area | null
  inside: boolean
  distanceKm: number | null
}

export interface CoverageCounts {
  places: number
  verified: number
  withHours: number
  withPhone: number
}

/** GET /areas/:id/coverage (ADMIN). */
export interface AreaCoverage {
  area: Area & { status: AreaStatus }
  total: CoverageCounts
  categories: (CoverageCounts & { slug: string; nameAr: string; nameEn: string })[]
}
