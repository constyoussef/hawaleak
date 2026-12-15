import type { AttributeValue, PlaceAttributes, PlaceCategory } from "./category"

/** null removes the value. */
type AttributeValueInput = AttributeValue | null

export enum PlaceType {
  RESTAURANT = "RESTAURANT",
  CAFE = "CAFE",
  PHARMACY = "PHARMACY",
  CLINIC = "CLINIC",
  BARBERSHOP = "BARBERSHOP",
  GYM = "GYM",
}

/** How far the pin can be trusted (ADR-053). */
export type LocationStatus = "UNVERIFIED" | "PENDING" | "VERIFIED" | "DISPUTED"

/** Where the pin came from (ADR-053); staff responses only. */
export type LocationSource = "FIELD_GPS" | "OWNER_PIN" | "ADMIN_PIN" | "CORRECTION" | "LEGACY"

/** The trust summary of a place's pin, on every place response (BL1.4). */
export interface PlaceLocation {
  status: LocationStatus
  /** Metres of the GPS fix behind the pin, when known. */
  accuracyM: number | null
  /** ISO; null until a verification happens (BL2). */
  verifiedAt: string | null
}

/**
 * Where to send someone who taps "get me there" (ADR-052): the place's own
 * entrance, else the building's primary entrance, else the building's point
 * (the place uses it as its own and no entrance exists), else the place's
 * own point.
 */
export interface PlaceNavigation {
  lat: number
  lng: number
  kind: "ENTRANCE" | "PLACE" | "BUILDING"
  entranceId?: string
  description?: string | null
  descriptionAr?: string | null
}

/** The building a place is in (detail only; ADR-052, BL1.5). */
export interface PlaceBuilding {
  id: string
  name: string | null
  nameAr: string | null
  street: string | null
  streetAr: string | null
  buildingNumber: string | null
  landmark: string | null
  landmarkAr: string | null
}

export interface PlaceFloor {
  /** 0 ground, -1 basement, 1 first … */
  level: number
  label: string
  labelAr: string
}

export type UnitKind = "APARTMENT" | "SHOP" | "OFFICE" | "OTHER"

export interface PlaceUnit {
  label: string
  kind: UnitKind
}

export type EntranceKind = "MAIN" | "SIDE" | "BACK" | "SHOP_FRONT" | "OTHER"

/** The entrance the place itself points at (detail only). */
export interface PlaceEntrance {
  kind: EntranceKind
  description: string | null
  descriptionAr: string | null
  /** null = unknown. */
  stepFree: boolean | null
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
  /**
   * Legacy (compat): null for categories added as data (M1.2). Clients
   * that don't send `X-Client-Supports: categories` never see those places,
   * so for them it's always set. Read `category` instead.
   */
  type: PlaceType | null
  categoryId: string
  /** Present on every place response from M1.2. */
  category: PlaceCategory
  /** Category attribute values by key (M1.2). */
  attributes: PlaceAttributes
  name: string
  nameAr: string | null
  lat: number
  lng: number
  address: string | null
  addressAr: string | null
  district: string | null
  /** Structured address and how to find the door (ADR-052, BL1.4). */
  street: string | null
  streetAr: string | null
  /** Text: "12 أ", "ع 5". */
  buildingNumber: string | null
  landmark: string | null
  landmarkAr: string | null
  accessNotes: string | null
  accessNotesAr: string | null
  location: PlaceLocation
  /**
   * Building links (ADR-052, BL1.5), additive. `navigation`, `floor` and
   * `unit` are on every place response; `building` and `entrance` on the
   * detail (GET /places/:id) only. null = standalone / not set.
   */
  navigation?: PlaceNavigation
  floor?: PlaceFloor | null
  unit?: PlaceUnit | null
  building?: PlaceBuilding | null
  entrance?: PlaceEntrance | null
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
  /** What the place sells or does, free text ("بيتزا، كريب"). */
  offerings?: string | null
  /** Restaurants: a stored cuisine value (admin OPTIONS.cuisineType). */
  cuisineType?: string | null
  /** Restaurants: menu photo (or link). */
  menuUrl?: string | null
  /** Browse with `q` only: how the place matched, strongest first. */
  match?: SearchMatch
}

/** How a search result matched: its name, its type, what it offers, or its district. */
export type SearchMatch = "name" | "category" | "offering" | "district"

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
  /** Either `categoryId` (M1.2) or the legacy `type`. */
  type?: PlaceType
  categoryId?: string
  /** Category attribute values, checked against its definitions. */
  attributes?: Record<string, AttributeValueInput>
  name: string
  nameAr?: string
  lat: number
  lng: number
  /** Metres of the GPS fix behind lat/lng (0-5000); stored server-side. */
  accuracyM?: number
  street?: string
  streetAr?: string
  buildingNumber?: string
  landmark?: string
  landmarkAr?: string
  accessNotes?: string
  accessNotesAr?: string
  phone?: string
  whatsapp?: string
  coverImage?: string
  images?: string[]
  hasDelivery?: boolean
  isOpen24Hours?: boolean
  hasBloodPressure?: boolean
  hasBloodSugar?: boolean
  cuisineType?: string
  /** Free text: what the place sells or does. */
  offerings?: string
  /** Restaurants: uploaded menu photo URL. */
  menuUrl?: string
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

/** GET /places/in-bounds: `truncated` = more matched than `limit` (zoom in). */
export interface PlacesInBoundsResponse {
  items: PublicPlace[]
  truncated: boolean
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

// ── Sprint 2: browse, pilot area, QA ────────────────────────────────────

/** The area the app serves by default (server config; never hardcoded in clients). */
export interface PilotArea {
  id: string
  name: string
  nameAr: string
  lat: number
  lng: number
  radiusKm: number
  /** Built-in place types that have at least one place in the area, with counts. */
  types: { type: PlaceType; count: number }[]
  /** Every category with at least one place in the area, by slug (M1.2). */
  categories?: { slug: string; count: number }[]
}

/** GET /places/browse query. All optional. */
export interface BrowseQuery {
  /** Area slug (M1.3). Absent: the API's default area (old apps). */
  area?: string
  /** Legacy built-in type filter; prefer `category`. */
  type?: PlaceType
  /** Category slug (M1.2). Filterable fields go as `attr.<key>=<value>`. */
  category?: string
  /** The user's position. Ignored (usedLocation=false) when outside the area. */
  lat?: number
  lng?: number
  openNow?: boolean
  delivery?: boolean
  open24h?: boolean
  /**
   * Search v1: names, type words, cuisine/offerings/menu and district,
   * Arabic-normalised and typo-tolerant. Results then carry `match` and
   * are ordered by match strength first.
   */
  q?: string
  page?: number
  pageSize?: number
}

/**
 * GET /places/browse. Sorted: open places first, then nearest (when the
 * user's location is used) or best rated.
 */
export interface BrowseResponse {
  items: PublicPlace[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
  /** False when no position was sent or it was outside the area: no distances. */
  usedLocation: boolean
}

/** Data-quality problems the admin QA view lists. */
export type QaIssue = 'missingHours' | 'missingPhone' | 'unverified' | 'stale'

/** GET /places/qa/summary (staff). */
export type QaSummary = Record<QaIssue, number> & { total: number }

/** GET /places/qa?issue=…&page=…&pageSize=… (staff); items are full place records. */
export interface QaListResponse {
  items: (PublicPlace & { source?: string; verifiedAt?: string | null; collectedAt?: string | null })[]
  total: number
  page: number
  pageSize: number
}
