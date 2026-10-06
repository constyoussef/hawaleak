export enum PlaceType {
  RESTAURANT = "RESTAURANT",
  CAFE = "CAFE",
  PHARMACY = "PHARMACY",
  CLINIC = "CLINIC",
  BARBERSHOP = "BARBERSHOP",
  GYM = "GYM",
}

export enum EntryStatus {
  NOT_STARTED = "NOT_STARTED",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETE = "COMPLETE",
  NEEDS_REVIEW = "NEEDS_REVIEW",
}

export interface Place {
  id: string
  name: string
  type: PlaceType
  crowdStatus: "LOW" | "MODERATE" | "HIGH"
  lat: number
  lng: number
  openHours: Record<string, { open: string; close: string }>
  createdAt: Date
  updatedAt: Date
}

/**
 * A place as the public API returns it (GET /places/nearby, /trending,
 * /reels, /:id). Internal columns — team notes, Wi-Fi SSID, entry status,
 * owner — are never included. Dates arrive as ISO strings over JSON.
 * Type-specific columns (cuisineType, gymType, …) are present but not
 * listed here; read them per type where needed.
 */
export interface PublicPlace {
  id: string
  type: PlaceType
  name: string
  nameAr: string | null
  lat: number
  lng: number
  address: string | null
  addressAr: string | null
  district: string | null
  crowdStatus: "LOW" | "MODERATE" | "HIGH"
  coverImage: string | null
  images: string[]
  videoUrl: string | null
  likeCount: number
  saveCount: number
  rating: number
  openHours: string | null
  closingDay: string | null
  phone: string | null
  whatsapp: string | null
  acceptsCards: boolean
  createdAt: string
  updatedAt: string
  /** Present when the request included a point (lat/lng). */
  distanceKm?: number
}

/** GET /places/nearby and /places/trending. */
export interface PlaceListResponse {
  items: PublicPlace[]
}

/** GET /places/reels. */
export interface ReelsPageResponse {
  items: PublicPlace[]
  page: number
  pageSize: number
  hasMore: boolean
}

/** POST /places/:id/like and /save. */
export interface ToggleCountResponse {
  id: string
  on: boolean
  count: number
}
