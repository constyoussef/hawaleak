import type { PlaceCategory, EntranceKind, LocationSource, LocationStatus, UnitKind } from "@hawaleak/types"

/** What the staff buildings API returns (BL1.5a). Never carries user ids; `locationVersion` is on the detail only. */
export interface BuildingRow {
  id: string
  areaId: string
  name: string | null
  nameAr: string | null
  lat: number
  lng: number
  street: string | null
  streetAr: string | null
  buildingNumber: string | null
  district: string | null
  landmark: string | null
  landmarkAr: string | null
  floorsAbove: number | null
  floorsBelow: number | null
  locationSource: LocationSource
  locationAccuracyM: number | null
  locationStatus: LocationStatus
  locationVerifiedAt: string | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

/** GET /buildings item. */
export interface BuildingListItem extends BuildingRow {
  _count: { places: number; entrances: number; floors: number }
}

export interface BuildingList {
  items: BuildingListItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/** GET /buildings/nearby item, and a NEARBY_BUILDINGS candidate. */
export interface BuildingCandidate extends BuildingRow {
  distanceM: number
}

export interface Entrance {
  id: string
  buildingId: string
  kind: EntranceKind
  lat: number
  lng: number
  description: string | null
  descriptionAr: string | null
  isPrimary: boolean
  /** null = unknown. */
  stepFree: boolean | null
  locationSource: LocationSource
  locationAccuracyM: number | null
  locationStatus: LocationStatus
}

export interface Unit {
  id: string
  floorId: string
  label: string
  kind: UnitKind
}

export interface Floor {
  id: string
  buildingId: string
  level: number
  label: string
  labelAr: string
  sort: number
  units: Unit[]
}

/** A place named in a 409 (ENTRANCE_IN_USE, FLOOR_IN_USE, UNIT_IN_USE, BUILDING_HAS_PLACES): at most 20. */
export interface BlockingPlace {
  id: string
  name: string
  nameAr: string | null
}

/** A place linked to the building (GET /buildings/:id). */
export interface LinkedPlace {
  id: string
  name: string
  nameAr: string | null
  category: Pick<PlaceCategory, "id" | "nameAr" | "nameEn" | "icon" | "colorKey"> | null
  branchStatus: string
  floorId: string | null
  unitId: string | null
  entranceId: string | null
}

export interface BuildingDetail extends BuildingRow {
  /** The lock counter: goes up with every pin move. Shown read-only. */
  locationVersion: number
  entrances: Entrance[]
  floors: Floor[]
  places: LinkedPlace[]
}

/** Place-form picker: the part of a building the form needs. */
export type PickerBuilding = Pick<
  BuildingDetail,
  "id" | "name" | "nameAr" | "street" | "streetAr" | "buildingNumber" | "landmark" | "landmarkAr" | "lat" | "lng" | "areaId" | "entrances" | "floors"
>
