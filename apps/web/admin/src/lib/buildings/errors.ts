/**
 * The API's 400 codes for building links on a place (place-links.ts) and
 * the form field each belongs to. Messages live in `forms.building.errors`.
 */
export type LinkField = "buildingId" | "floorId" | "unitId" | "entranceId" | "useBuildingPoint"

export const LINK_ERRORS: Record<string, LinkField> = {
  BUILDING_NOT_FOUND: "buildingId",
  BUILDING_ARCHIVED: "buildingId",
  BUILDING_AREA_MISMATCH: "buildingId",
  FLOOR_NOT_IN_BUILDING: "floorId",
  UNIT_NOT_IN_BUILDING: "unitId",
  UNIT_FLOOR_MISMATCH: "unitId",
  ENTRANCE_NOT_IN_BUILDING: "entranceId",
  LINK_REQUIRES_BUILDING: "buildingId",
}

/** The field a link error code belongs to, or null for any other code. */
export const linkErrorField = (code: string | null | undefined): LinkField | null =>
  (code && LINK_ERRORS[code]) || null
