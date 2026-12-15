import { Prisma } from '@prisma/client'
import { CATEGORY_PUBLIC_SELECT } from '../categories/categories.service'
import type { HoursExceptionDto } from './dto/hours.dto'
import { navigationTarget, type NavEntrance } from '../buildings/navigation'
import { applyOverride, HoursExceptionRow, HoursRow, openStatus } from './hours'

/**
 * Places installed apps can render: the six legacy categories (they carry a
 * `type`). See common/client-supports.ts.
 */
export const LEGACY_ONLY = {
  type: { not: null },
} satisfies Prisma.PlaceWhereInput

/** Internal columns never sent to anonymous clients. */
export const PUBLIC_OMIT = {
  notes: true,
  wifiSsid: true,
  entryStatus: true,
  collectedById: true,
  source: true,
  businessId: true,
  // Pin provenance internals (ADR-053): the public sees only `location`.
  locationSource: true,
  locationVerifiedById: true,
  locationVersion: true,
  // The nested building / floor / unit / entrance objects replace them.
  buildingId: true,
  floorId: true,
  unitId: true,
  entranceId: true,
} as const

/**
 * What every place response includes: weekly hours + exceptions that still
 * matter (ended yesterday or later), and the category (M1.2).
 */
const NAV_ENTRANCE_SELECT = {
  id: true,
  lat: true,
  lng: true,
  description: true,
  descriptionAr: true,
} as const

export const hoursInclude = () =>
  ({
    category: { select: CATEGORY_PUBLIC_SELECT },
    // Building links (ADR-052, BL1.5): what `navigation`, `floor`, `unit`
    // and the detail's `building` / `entrance` are built from. Prisma
    // batches each relation into one query for the whole list: no N+1.
    building: {
      select: {
        id: true,
        name: true,
        nameAr: true,
        street: true,
        streetAr: true,
        buildingNumber: true,
        landmark: true,
        landmarkAr: true,
        lat: true,
        lng: true,
        entrances: {
          where: { isPrimary: true },
          take: 1,
          select: NAV_ENTRANCE_SELECT,
        },
      },
    },
    floor: { select: { level: true, label: true, labelAr: true } },
    unit: { select: { label: true, kind: true } },
    entrance: {
      select: { ...NAV_ENTRANCE_SELECT, kind: true, stepFree: true },
    },
    hours: {
      orderBy: [{ weekday: 'asc' as const }, { opensMin: 'asc' as const }],
    },
    hoursExceptions: {
      where: { endsOn: { gte: new Date(Date.now() - 86_400_000) } },
      orderBy: { startsOn: 'asc' as const },
    },
  }) satisfies Prisma.PlaceInclude

/**
 * Attach the computed open status (null when no structured hours), with the
 * owner's temporary override applied. The override fields themselves are
 * stripped: public clients only see their effect in `openStatus`. The pin's
 * trust columns are folded into one `location` object the same way.
 */
export function withOpenStatus<
  T extends {
    hours: HoursRow[]
    hoursExceptions: HoursExceptionRow[]
    statusOverride?: 'OPEN' | 'CLOSED' | null
    overrideUntil?: Date | null
    locationStatus?: string
    locationAccuracyM?: number | null
    locationVerifiedAt?: Date | null
    lat?: number
    lng?: number
    building?: PlaceBuildingRow | null
    entrance?: PlaceEntranceRow | null
    floor?: unknown
    unit?: unknown
  },
>(place: T) {
  const {
    building,
    entrance,
    statusOverride,
    overrideUntil,
    locationStatus,
    locationAccuracyM,
    locationVerifiedAt,
    ...rest
  } = place
  const computed = openStatus(place.hours, place.hoursExceptions)
  return {
    ...rest,
    // How far to trust the pin (BL1.4); undefined only for rows that were
    // selected without the column (partial selects in unit specs).
    ...(locationStatus !== undefined && {
      location: {
        status: locationStatus,
        accuracyM: locationAccuracyM ?? null,
        verifiedAt: locationVerifiedAt ?? null,
      },
    }),
    // Lists carry `navigation`, `floor` and `unit` only; the detail adds the
    // `building` and `entrance` objects (withBuilding). Absent when the row
    // was selected without the building include (partial selects).
    ...(building !== undefined &&
      place.lat !== undefined &&
      place.lng !== undefined && {
        navigation: navigationTarget(
          { lat: place.lat, lng: place.lng },
          entrance,
          building,
        ),
      }),
    openStatus: applyOverride(
      computed,
      statusOverride,
      overrideUntil,
      place.hours,
      place.hoursExceptions,
    ),
  }
}

/** An hours exception from the API body as PlaceHoursException columns. */
export const toExceptionData = (e: HoursExceptionDto) => ({
  startsOn: new Date(e.startsOn),
  endsOn: new Date(e.endsOn),
  closed: e.closed,
  opensMin: e.closed ? null : (e.opensMin ?? null),
  closesMin: e.closed ? null : (e.closesMin ?? null),
  label: e.label ?? null,
})

export const round1 = (n: number) => Math.round(n * 10) / 10

type PlaceEntranceRow = NavEntrance & {
  kind: string
  stepFree: boolean | null
}

type PlaceBuildingRow = {
  id: string
  name: string | null
  nameAr: string | null
  street: string | null
  streetAr: string | null
  buildingNumber: string | null
  landmark: string | null
  landmarkAr: string | null
  lat: number
  lng: number
  entrances?: NavEntrance[]
}

/**
 * The place detail's extra objects (ADR-052): the building summary and the
 * place's own entrance, without coordinates (those live in `navigation`).
 * `null` when the place has none.
 */
export function buildingDetail(place: {
  building?: PlaceBuildingRow | null
  entrance?: PlaceEntranceRow | null
}) {
  if (place.building === undefined) return {}
  const b = place.building
  const e = place.entrance
  return {
    building: b && {
      id: b.id,
      name: b.name,
      nameAr: b.nameAr,
      street: b.street,
      streetAr: b.streetAr,
      buildingNumber: b.buildingNumber,
      landmark: b.landmark,
      landmarkAr: b.landmarkAr,
    },
    entrance: e && {
      kind: e.kind,
      description: e.description,
      descriptionAr: e.descriptionAr,
      stepFree: e.stepFree,
    },
  }
}
