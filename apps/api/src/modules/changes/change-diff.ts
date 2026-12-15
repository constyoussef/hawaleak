import { ChangeSource, UserRole } from '@prisma/client'
import type { JwtPayload } from '../auth/jwt-payload'
import { LEGACY_COLUMNS, asAttributes } from '../categories/attributes'

/** Who a change is recorded against (M1.4). */
export interface ChangeActor {
  id: string | null
  role: UserRole | null
  source: ChangeSource
}

/** One changed field, as stored in PlaceChange. */
export interface FieldChange {
  field: string
  oldValue: unknown
  newValue: unknown
}

/**
 * The source of a staff write: field collection (a `fieldCollected` write
 * or a data-entry account) or an admin in the panel.
 */
export function staffActor(
  user: Pick<JwtPayload, 'sub' | 'role'>,
  fieldCollected = false,
): ChangeActor {
  const collector = fieldCollected || user.role === UserRole.DATA_ENTRY
  return {
    id: user.sub,
    role: user.role,
    source: collector ? ChangeSource.COLLECTOR : ChangeSource.STAFF,
  }
}

export const ownerActor = (userId: string): ChangeActor => ({
  id: userId,
  role: UserRole.PLACE_OWNER,
  source: ChangeSource.OWNER,
})

/** Owner edits to these wait for an admin (ack or revert). */
const REVIEWED_OWNER_FIELDS = new Set(['phone', 'whatsapp'])

export const needsReview = (actor: ChangeActor, field: string) =>
  actor.source === ChangeSource.OWNER && REVIEWED_OWNER_FIELDS.has(field)

/**
 * Fields a revert can't restore on its own: creation, moves (category,
 * area, point — they carry other fields along), stamps, the owner's
 * temporary open/closed override and doctors' practices.
 */
const NOT_REVERTIBLE = new Set([
  'created',
  'categoryId',
  'areaId',
  'lat',
  'lng',
  'verifiedAt',
  'statusOverride',
  'overrideUntil',
  // Pin provenance and trust follow the point, never on their own (ADR-053).
  'locationSource',
  'locationAccuracyM',
  'locationStatus',
  'locationVerifiedAt',
  'locationVerifiedById',
])

export const isRevertible = (field: string) =>
  !NOT_REVERTIBLE.has(field) && !field.startsWith('practice:')

/** A value as JSON: dates as ISO strings, undefined as null. */
export function toJson(value: unknown): unknown {
  if (value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  return value
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(toJson(a)) === JSON.stringify(toJson(b))

/** Columns never logged: bookkeeping, or derived from other fields. */
const NEVER_LOGGED = new Set([
  'updatedAt',
  'createdAt',
  'id',
  // Optimistic-lock counter, bumped with every pin move (an `{ increment }`).
  'locationVersion',
])

/**
 * The changed fields of a place write: `data` (what is written) against
 * `before` (the row). Attributes are compared key by key
 * (`attributes.<key>`). When attributes are written, the legacy columns
 * and `type` are mirrors of them and are not logged twice.
 */
export function diffFields(
  before: Record<string, unknown>,
  data: Record<string, unknown>,
): FieldChange[] {
  const writesAttributes = data.attributes !== undefined
  const changes: FieldChange[] = []
  for (const [field, value] of Object.entries(data)) {
    if (value === undefined || NEVER_LOGGED.has(field)) continue
    if (field === 'attributes') {
      changes.push(...diffAttributes(before.attributes, value))
      continue
    }
    if (writesAttributes && (field === 'type' || LEGACY_COLUMNS.has(field)))
      continue
    if (!same(before[field], value))
      changes.push({
        field,
        oldValue: toJson(before[field]),
        newValue: toJson(value),
      })
  }
  return changes
}

function diffAttributes(before: unknown, after: unknown): FieldChange[] {
  const a = asAttributes(before)
  const b = asAttributes(after)
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
  return keys
    .filter((k) => !same(a[k], b[k]))
    .map((k) => ({
      field: `attributes.${k}`,
      oldValue: toJson(a[k]),
      newValue: toJson(b[k]),
    }))
}

/** A schedule as logged: weekly rows and exceptions, in a stable order. */
export interface ScheduleValue {
  weekly: { weekday: number; opensMin: number; closesMin: number }[]
  exceptions: {
    startsOn: string
    endsOn: string
    closed: boolean
    opensMin: number | null
    closesMin: number | null
    label: string | null
  }[]
}

const day = (d: Date | string) =>
  (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10)

export function scheduleValue(
  weekly: { weekday: number; opensMin: number; closesMin: number }[],
  exceptions: {
    startsOn: Date | string
    endsOn: Date | string
    closed?: boolean | null
    opensMin?: number | null
    closesMin?: number | null
    label?: string | null
  }[],
): ScheduleValue {
  return {
    weekly: weekly
      .map(({ weekday, opensMin, closesMin }) => ({
        weekday,
        opensMin,
        closesMin,
      }))
      .sort(
        (x, y) =>
          x.weekday - y.weekday ||
          x.opensMin - y.opensMin ||
          x.closesMin - y.closesMin,
      ),
    exceptions: exceptions
      .map((e) => ({
        startsOn: day(e.startsOn),
        endsOn: day(e.endsOn),
        closed: !!e.closed,
        opensMin: e.opensMin ?? null,
        closesMin: e.closesMin ?? null,
        label: e.label ?? null,
      }))
      .sort((x, y) => x.startsOn.localeCompare(y.startsOn)),
  }
}

/** One `hours` change, or none when the schedule is the same. */
export function diffSchedule(
  before: ScheduleValue,
  after: ScheduleValue,
): FieldChange[] {
  return same(before, after)
    ? []
    : [{ field: 'hours', oldValue: before, newValue: after }]
}

/** Writes made by the API itself, with no signed-in user (scripts, tests). */
export const SYSTEM_ACTOR: ChangeActor = {
  id: null,
  role: null,
  source: ChangeSource.SYSTEM,
}
