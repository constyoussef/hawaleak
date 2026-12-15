import { BadRequestException } from '@nestjs/common'
import type { LocationSource, PrismaClient } from '@prisma/client'

/** What a staff place write may say about the building (ADR-052, BL1.5). */
export interface LinkInput {
  buildingId?: string | null
  floorId?: string | null
  unitId?: string | null
  entranceId?: string | null
  useBuildingPoint?: boolean
}

/** The place's current links (all null for a new or standalone place). */
export interface LinkState {
  buildingId: string | null
  floorId: string | null
  unitId: string | null
  entranceId: string | null
}

export const NO_LINKS: LinkState = {
  buildingId: null,
  floorId: null,
  unitId: null,
  entranceId: null,
}

type Reader = Pick<
  PrismaClient,
  'building' | 'buildingFloor' | 'buildingUnit' | 'buildingEntrance'
>

export const LINK_KEYS = [
  'buildingId',
  'floorId',
  'unitId',
  'entranceId',
  'useBuildingPoint',
] as const

/** 400 with a machine-readable `code`. */
export const bad = (code: string, message: string) =>
  new BadRequestException({ statusCode: 400, code, message, error: 'Bad Request' })

export interface ResolvedLinks {
  /** The columns to write (always the full set, so a clear is explicit). */
  data: LinkState
  building: {
    id: string
    areaId: string
    lat: number
    lng: number
    locationSource: LocationSource
    locationAccuracyM: number | null
  } | null
  /** Set when `useBuildingPoint`: the place takes the building's pin. */
  point: {
    lat: number
    lng: number
    source: LocationSource
    accuracyM: number | null
  } | null
}

/**
 * The consistency rules for a place's building links, in one place so
 * create and update share them:
 * - floor / unit / entrance only with a building, and inside that building;
 * - a unit implies its floor (a contradicting floor is a 400);
 * - `buildingId: null` clears floor, unit and entrance;
 * - moving to another building drops the old floor, unit and entrance unless
 *   new ones are sent;
 * - no archived building is newly linked.
 * `current` is the place as stored (NO_LINKS on create). Returns the columns
 * to write; throws 400 `code`s otherwise. Area equality is checked by
 * `assertBuildingArea` once the place's final area is known.
 */
export async function resolvePlaceLinks(
  db: Reader,
  current: LinkState,
  input: LinkInput,
): Promise<ResolvedLinks> {
  const buildingId =
    input.buildingId !== undefined ? input.buildingId : current.buildingId
  const buildingChanged = buildingId !== current.buildingId

  if (buildingId === null) {
    // `buildingId: null` (or never linked) clears the rest; sending one anyway is a contradiction.
    const stray = (['floorId', 'unitId', 'entranceId'] as const).filter(
      (k) => input[k] !== undefined && input[k] !== null,
    )
    if (stray.length > 0)
      throw bad('LINK_REQUIRES_BUILDING', 'floorId, unitId and entranceId need a building')
    if (input.useBuildingPoint)
      throw bad('LINK_REQUIRES_BUILDING', 'useBuildingPoint needs a building')
    return { data: { ...NO_LINKS }, building: null, point: null }
  }

  const building = await db.building.findUnique({
    where: { id: buildingId },
    select: {
      id: true,
      areaId: true,
      lat: true,
      lng: true,
      archivedAt: true,
      locationSource: true,
      locationAccuracyM: true,
    },
  })
  if (!building) throw bad('BUILDING_NOT_FOUND', 'Unknown building')
  if (buildingChanged && building.archivedAt)
    throw bad('BUILDING_ARCHIVED', 'This building is archived')

  // Unset links of another building are dropped; same-building ones are kept.
  const keep = (k: 'floorId' | 'unitId' | 'entranceId') =>
    input[k] !== undefined ? input[k] : buildingChanged ? null : current[k]
  let floorId = keep('floorId')
  // Naming another floor without a unit resets the unit.
  const unitId =
    input.unitId === undefined &&
    input.floorId !== undefined &&
    input.floorId !== current.floorId
      ? null
      : keep('unitId')
  const entranceId = keep('entranceId')

  if (unitId) {
    const unit = await db.buildingUnit.findUnique({
      where: { id: unitId },
      select: { floorId: true, floor: { select: { buildingId: true } } },
    })
    if (!unit || unit.floor.buildingId !== buildingId)
      throw bad('UNIT_NOT_IN_BUILDING', 'The unit is not in this building')
    if (input.floorId && input.floorId !== unit.floorId)
      throw bad('UNIT_FLOOR_MISMATCH', 'The unit is on another floor')
    floorId = unit.floorId
  }
  if (floorId) {
    const floor = await db.buildingFloor.findUnique({
      where: { id: floorId },
      select: { buildingId: true },
    })
    if (!floor || floor.buildingId !== buildingId)
      throw bad('FLOOR_NOT_IN_BUILDING', 'The floor is not in this building')
  }
  if (entranceId) {
    const entrance = await db.buildingEntrance.findUnique({
      where: { id: entranceId },
      select: { buildingId: true },
    })
    if (!entrance || entrance.buildingId !== buildingId)
      throw bad('ENTRANCE_NOT_IN_BUILDING', 'The entrance is not in this building')
  }

  return {
    data: { buildingId, floorId: floorId ?? null, unitId: unitId ?? null, entranceId: entranceId ?? null },
    building,
    point: input.useBuildingPoint
      ? {
          lat: building.lat,
          lng: building.lng,
          source: building.locationSource,
          accuracyM: building.locationAccuracyM,
        }
      : null,
  }
}

/** A place and its building must be in the same area (400 otherwise). */
export function assertBuildingArea(
  building: { areaId: string } | null,
  placeAreaId: string,
) {
  if (building && building.areaId !== placeAreaId)
    throw bad('BUILDING_AREA_MISMATCH', 'The building is in a different area')
}
