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
  /** Computed by the server in Cairo time; null when hours aren't structured yet. */
  openStatus: OpenStatus | null
  hours: PlaceHoursRow[]
  hoursExceptions: PlaceHoursException[]
  hasDelivery: boolean
  isOpen24Hours: boolean
}

/** One weekly opening interval, minutes from local (Cairo) midnight. */
export interface PlaceHoursRow {
  /** 0 = Sunday … 6 = Saturday */
  weekday: number
  opensMin: number
  /** <= opensMin means it closes after midnight; 0 → 1440 is a full day. */
  closesMin: number
}

/** Date-range override of the weekly hours (Ramadan, holidays, closure). */
export interface PlaceHoursException {
  startsOn: string // YYYY-MM-DD
  endsOn: string
  closed: boolean
  opensMin?: number | null
  closesMin?: number | null
  label?: string | null
}

export interface OpenStatus {
  openNow: boolean
  /** ISO instant the current opening ends; absent when open around the clock. */
  closesAt?: string
  /** ISO instant of the next opening, when closed. */
  opensAt?: string
}

/** Body of POST /places from the staff field tool (subset of place fields). */
export interface FieldPlaceInput {
  type: PlaceType
  name: string
  nameAr?: string
  lat: number
  lng: number
  phone?: string
  whatsapp?: string
  coverImage?: string
  images?: string[]
  hasDelivery?: boolean
  isOpen24Hours?: boolean
  hasBloodPressure?: boolean
  hasBloodSugar?: boolean
  cuisineType?: string
  hours?: { weekly: PlaceHoursRow[]; exceptions?: PlaceHoursException[] }
  /** Asks the server to record source/collector from the token. */
  fieldCollected?: boolean
}

/** POST /uploads/presign */
export interface PresignResponse {
  data: { uploadUrl: string; publicUrl: string; key: string }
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
