import type { EntranceKind, UnitKind } from '@hawaleak/types'
import { FLOOR_CHIPS, customFloor, floorFromChip, formatFloorAr, type FloorBody } from '@hawaleak/utils'

/**
 * Staff building API shapes the quick tool reads (BL1.5a). Only what the
 * app uses; the admin keeps the full set in its own lib.
 */
export interface BuildingCandidate {
  id: string
  name: string | null
  nameAr: string | null
  street: string | null
  streetAr: string | null
  buildingNumber: string | null
  lat: number
  lng: number
  distanceM: number
}

export interface BuildingEntrance {
  id: string
  kind: EntranceKind
  lat: number
  lng: number
  descriptionAr: string | null
  isPrimary: boolean
}

export interface BuildingFloor {
  id: string
  level: number
  label: string
  labelAr: string
  units: { id: string; label: string; kind: UnitKind }[]
}

export interface BuildingDetail extends Omit<BuildingCandidate, 'distanceM'> {
  entrances: BuildingEntrance[]
  floors: BuildingFloor[]
}

/** "مبنى 12 · شارع النصر", or the name, or a neutral label. */
export function buildingTitle(b: Pick<BuildingCandidate, 'nameAr' | 'name' | 'buildingNumber' | 'streetAr' | 'street'>): string {
  const name = b.nameAr || b.name
  const number = b.buildingNumber ? `مبنى ${b.buildingNumber}` : ''
  const street = b.streetAr || b.street
  const head = name || number
  return [head, street].filter(Boolean).join(' · ') || 'مبنى من غير اسم'
}

export const GENERIC_SAVE_ERROR = 'الحفظ فشل. اتأكد من النت وجرّب تاني.'

/** The API's error codes for buildings and place links, in Arabic. */
export const CODE_MESSAGES: Record<string, string> = {
  NEARBY_BUILDINGS: 'فيه مبنى قريب منك. اختاره، أو أكّد إنه مبنى تاني.',
  BUILDING_NOT_FOUND: 'المبنى ده مش موجود.',
  BUILDING_ARCHIVED: 'المبنى ده متأرشف. اختار مبنى تاني.',
  BUILDING_AREA_MISMATCH: 'المبنى ده في منطقة غير منطقة المكان.',
  BUILDING_AREA_HAS_PLACES: 'في أماكن مربوطة بالمبنى، مينفعش تتغيّر منطقته.',
  BUILDING_HAS_PLACES: 'في أماكن مربوطة بالمبنى ده.',
  FLOOR_NOT_IN_BUILDING: 'الدور ده مش تابع للمبنى.',
  FLOOR_EXISTS: 'الدور ده موجود في المبنى بالفعل.',
  FLOOR_IN_USE: 'في مكان مربوط بالدور ده.',
  UNIT_NOT_IN_BUILDING: 'الوحدة دي مش تابعة للمبنى.',
  UNIT_FLOOR_MISMATCH: 'الوحدة دي مش على الدور المختار.',
  UNIT_EXISTS: 'الوحدة دي موجودة على الدور بالفعل.',
  UNIT_IN_USE: 'في مكان مربوط بالوحدة دي.',
  ENTRANCE_NOT_IN_BUILDING: 'الباب ده مش تابع للمبنى.',
  ENTRANCE_IN_USE: 'في مكان مربوط بالباب ده.',
  LINK_REQUIRES_BUILDING: 'اختار المبنى الأول.',
}

interface ApiErrorLike {
  response?: { data?: { code?: unknown; candidates?: unknown } }
}

export function errorCode(error: unknown): string | null {
  const code = (error as ApiErrorLike | null)?.response?.data?.code
  return typeof code === 'string' ? code : null
}

/** Arabic text for a failed building call: the API's code if we know it, else the generic save error. */
export function buildingErrorMessage(error: unknown): string {
  const code = errorCode(error)
  return (code && CODE_MESSAGES[code]) || GENERIC_SAVE_ERROR
}

/** The buildings a 409 NEARBY_BUILDINGS found, or null for any other error. */
export function nearbyCandidates(error: unknown): BuildingCandidate[] | null {
  if (errorCode(error) !== 'NEARBY_BUILDINGS') return null
  const list = (error as ApiErrorLike).response?.data?.candidates
  return Array.isArray(list) ? (list as BuildingCandidate[]) : null
}

/** What the collector picked for the floor: a quick chip or a custom label and level. */
export type FloorChoice = { kind: 'chip'; key: string } | { kind: 'custom'; label: string; level: string }

/** The choice as the API's floor body; null while incomplete or invalid. */
export function floorBodyOf(choice: FloorChoice | null): FloorBody | null {
  if (!choice) return null
  return choice.kind === 'chip' ? floorFromChip(choice.key) : customFloor(choice.label, choice.level)
}

/** The building's existing floor for this body (same level and Arabic label, the API's unique key). */
export function findFloor(floors: readonly BuildingFloor[], body: FloorBody): BuildingFloor | undefined {
  return floors.find((f) => f.level === body.level && f.labelAr === body.labelAr)
}

/** The floor's existing unit with this label. */
export function findUnit(floor: BuildingFloor | undefined, label: string): { id: string } | undefined {
  const wanted = label.trim()
  return floor?.units.find((u) => u.label === wanted)
}

export interface LinkChoice {
  buildingId: string
  floorId?: string
  unitId?: string
  entranceId?: string
  useBuildingPoint: boolean
}

/** PATCH /places/:id body for the links; `useBuildingPoint` only when asked. */
export function linkBody(c: LinkChoice) {
  return {
    buildingId: c.buildingId,
    floorId: c.floorId ?? null,
    unitId: c.unitId ?? null,
    entranceId: c.entranceId ?? null,
    ...(c.useBuildingPoint && { useBuildingPoint: true }),
  }
}

/** Chips the quick tool offers (the shared vocabulary). */
export const FLOOR_CHOICES = FLOOR_CHIPS
export const MAIN_ENTRANCE_NOTE = 'الباب اللي أنت واقف عنده'

/** One line on how a place is linked now ("مبنى 12 · الدور الأول · شقة 5"), or undefined when it is not. */
export function currentLinkSummary(place: {
  building?: Parameters<typeof buildingTitle>[0] | null
  floor?: { level: number; labelAr: string } | null
  unit?: { label: string } | null
}): string | undefined {
  if (!place.building) return undefined
  return [
    `دلوقتي: ${buildingTitle(place.building)}`,
    place.floor ? formatFloorAr(place.floor) : '',
    place.unit?.label ?? '',
  ]
    .filter(Boolean)
    .join(' · ')
}
