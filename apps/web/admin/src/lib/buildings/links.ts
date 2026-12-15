/**
 * A place's building links in the form (BL1.5b): the pure rules for the
 * floor, unit and entrance selects and for what the save sends. The API
 * re-checks all of it (place-links.ts); this keeps the form consistent so
 * those 400s stay rare.
 */
export interface LinkState {
  buildingId: string | null
  floorId: string | null
  unitId: string | null
  entranceId: string | null
}

export interface LinkChoice extends LinkState {
  useBuildingPoint: boolean
}

export const NO_LINK: LinkChoice = { buildingId: null, floorId: null, unitId: null, entranceId: null, useBuildingPoint: false }

type FloorWithUnits = { id: string; units: { id: string }[] }

/** A new building: floor, unit and entrance of the old one make no sense, and neither does the point choice. */
export const chooseBuilding = (buildingId: string | null): LinkChoice => ({ ...NO_LINK, buildingId })

/** A floor change drops a unit that is on another floor. */
export function chooseFloor(link: LinkChoice, floors: FloorWithUnits[], floorId: string | null): LinkChoice {
  const keepUnit = floorId !== null && floors.find((f) => f.id === floorId)?.units.some((u) => u.id === link.unitId)
  return { ...link, floorId, unitId: keepUnit ? link.unitId : null }
}

/** A unit sets its own floor. */
export function chooseUnit(link: LinkChoice, floors: FloorWithUnits[], unitId: string | null): LinkChoice {
  if (unitId === null) return { ...link, unitId: null }
  const floor = floors.find((f) => f.units.some((u) => u.id === unitId))
  return { ...link, unitId, floorId: floor ? floor.id : link.floorId }
}

/**
 * What to add to the place body. Nothing when the links are as loaded and
 * the building's point isn't asked for (so an ordinary edit never touches
 * them). `buildingId: null` alone removes the place from its building (the
 * API clears floor, unit and entrance). Otherwise all four are sent, with
 * `useBuildingPoint` only when it is on.
 */
export function linkPayload(initial: LinkState, next: LinkChoice): Record<string, unknown> {
  const changed = (["buildingId", "floorId", "unitId", "entranceId"] as const).some((k) => initial[k] !== next[k])
  const useBuildingPoint = next.useBuildingPoint && next.buildingId !== null
  if (!changed && !useBuildingPoint) return {}
  if (next.buildingId === null) return { buildingId: null }
  return {
    buildingId: next.buildingId,
    floorId: next.floorId,
    unitId: next.unitId,
    entranceId: next.entranceId,
    ...(useBuildingPoint && { useBuildingPoint: true }),
  }
}
