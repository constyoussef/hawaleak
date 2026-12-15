import { Prisma } from '@prisma/client'
import { CATEGORY_PUBLIC_SELECT } from '../categories/categories.service'
import type { HoursExceptionDto } from './dto/hours.dto'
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
} as const

/**
 * What every place response includes: weekly hours + exceptions that still
 * matter (ended yesterday or later), and the category (M1.2).
 */
export const hoursInclude = () =>
  ({
    category: { select: CATEGORY_PUBLIC_SELECT },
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
  },
>(place: T) {
  const {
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
