import type { EntranceKind, UnitKind } from '@hawaleak/types'
import { FLOOR_CHIPS, customFloor, floorFromChip, floorName, formatFloorAr, type FloorBody } from '@hawaleak/utils'
import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { errorText } from '@/i18n/errorText'
import { staffText } from '@/i18n/staff'
import { formatText } from '@/i18n/formatText'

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
export function buildingTitle(
  b: Pick<BuildingCandidate, 'nameAr' | 'name' | 'buildingNumber' | 'streetAr' | 'street'>,
  locale: LocaleCode = currentLocale(),
): string {
  const t = staffText(locale).building
  const name = b.nameAr || b.name
  const number = b.buildingNumber ? t.numbered({ number: b.buildingNumber }) : ''
  const street = b.streetAr || b.street
  const head = name || number
  return [head, street].filter(Boolean).join(t.separator) || t.unnamed
}

/** Arabic facade for tests and older callers (prefer `errorText(locale).save.failed`). */
export const GENERIC_SAVE_ERROR = errorText('ar').save.failed

/** The API's error codes for buildings and place links, in Arabic. */
/** The API's building error codes, in `locale`. */
export function buildingCodeMessage(code: string, locale: LocaleCode = currentLocale()): string | undefined {
  const messages: Record<string, string> = errorText(locale).building
  return Object.prototype.hasOwnProperty.call(messages, code) ? messages[code] : undefined
}

/** Arabic code messages, kept for tests (prefer `buildingCodeMessage`). */
export const CODE_MESSAGES: Record<string, string> = errorText('ar').building

interface ApiErrorLike {
  response?: { data?: { code?: unknown; candidates?: unknown } }
}

export function errorCode(error: unknown): string | null {
  const code = (error as ApiErrorLike | null)?.response?.data?.code
  return typeof code === 'string' ? code : null
}

/** Arabic text for a failed building call: the API's code if we know it, else the generic save error. */
export function buildingErrorMessage(error: unknown, locale: LocaleCode = currentLocale()): string {
  const code = errorCode(error)
  return (code && buildingCodeMessage(code, locale)) || errorText(locale).save.failed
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
/** Stored as the new main door's `descriptionAr`, so always the Arabic text. */
export const MAIN_ENTRANCE_NOTE = staffText('ar').building.mainEntranceNote

/** One line on how a place is linked now ("مبنى 12 · الدور الأول · شقة 5"), or undefined when it is not. */
export function currentLinkSummary(place: {
  building?: Parameters<typeof buildingTitle>[0] | null
  floor?: { level: number; labelAr: string; label?: string } | null
  unit?: { label: string } | null
}, locale: LocaleCode = currentLocale()): string | undefined {
  if (!place.building) return undefined
  const t = staffText(locale).building
  const floor = !place.floor
    ? ''
    : locale === 'ar'
      ? formatFloorAr(place.floor)
      : floorName({ label: place.floor.label ?? '', labelAr: place.floor.labelAr, level: place.floor.level }, locale, (level) =>
          formatText(locale).access[level < 0 ? 'basementLevel' : 'floorLevel']({ level: Math.abs(level) }),
        )
  return [t.current({ title: buildingTitle(place.building, locale) }), floor, place.unit?.label ?? '']
    .filter(Boolean)
    .join(t.separator)
}
