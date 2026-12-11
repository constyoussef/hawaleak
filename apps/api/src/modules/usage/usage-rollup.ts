import { Prisma, type UsageKind } from '@prisma/client'
import { addDays, cairoDay, cairoDayRange, dateToDay, dayToDate } from './cairo-day'

type Db = Prisma.TransactionClient

/** Where an area or place is absent, the key says `-`. */
const part = (v: string | null) => v ?? '-'

/** The primary key of a UsageDaily row; the same totals always get the same key. */
export const dailyKey = (day: string, areaId: string | null, kind: UsageKind, placeId: string | null) =>
  `${day}|${part(areaId)}|${kind}|${part(placeId)}`

/** The primary key of a UsageSearchDaily row. */
export const searchDailyKey = (day: string, areaId: string | null) => `${day}|${part(areaId)}`

/** The last Cairo day the rollup finished (days are rolled up in order, so every earlier day is done too). */
export async function lastRolledDay(db: Pick<Db, 'usageRollup'>): Promise<string | null> {
  const last = await db.usageRollup.findFirst({ orderBy: { day: 'desc' }, select: { day: true } })
  return last ? dateToDay(last.day) : null
}

export interface EventTotalRow {
  areaId: string | null
  kind: UsageKind
  placeId: string | null
  count: number
  uniques: number
}

/**
 * Event totals (rows and distinct installs) for the raw events in [start, end).
 * `createdAt` is a `timestamp(3)` holding UTC; the adapter sends a Date as a
 * UTC wall-clock string, and the explicit `::timestamp` keeps Postgres from
 * ever reading it in the session time zone (the same in the summary's raw SQL).
 */
export const eventTotals = (db: Pick<Db, '$queryRaw'>, start: Date, end: Date) =>
  db.$queryRaw<EventTotalRow[]>`
    SELECT "areaId", "kind"::text AS "kind", "placeId",
           COUNT(*)::int AS "count",
           COUNT(DISTINCT "installId")::int AS "uniques"
    FROM "UsageEvent"
    WHERE "createdAt" >= ${start}::timestamp AND "createdAt" < ${end}::timestamp
    GROUP BY "areaId", "kind", "placeId"`

/**
 * Rolls one finished Cairo day up into the permanent totals, in the
 * caller's transaction. Idempotent: it replaces everything it wrote for
 * that day (never adds to it), so a re-run, or a second instance, leaves
 * the same rows. Returns how many total rows the day has.
 */
export async function rollUpDay(db: Db, day: string): Promise<number> {
  const { start, end } = cairoDayRange(day)
  const date = dayToDate(day)
  const events = await eventTotals(db, start, end)
  const searches = await db.usageSearch.groupBy({
    by: ['areaId'],
    where: { day: date },
    _count: { _all: true },
  })
  const zero = await db.usageSearch.groupBy({
    by: ['areaId'],
    where: { day: date, resultCount: 0 },
    _count: { _all: true },
  })
  const zeroByArea = new Map(zero.map((z) => [z.areaId, z._count._all]))

  await db.usageDaily.deleteMany({ where: { day: date } })
  await db.usageSearchDaily.deleteMany({ where: { day: date } })
  if (events.length) {
    await db.usageDaily.createMany({
      data: events.map((r) => ({
        id: dailyKey(day, r.areaId, r.kind, r.placeId),
        day: date,
        areaId: r.areaId,
        kind: r.kind,
        placeId: r.placeId,
        count: r.count,
        uniqueInstalls: r.uniques,
      })),
    })
  }
  if (searches.length) {
    await db.usageSearchDaily.createMany({
      data: searches.map((s) => ({
        id: searchDailyKey(day, s.areaId),
        day: date,
        areaId: s.areaId,
        searches: s._count._all,
        zeroResults: zeroByArea.get(s.areaId) ?? 0,
      })),
    })
  }
  // The marker goes in last, in the same transaction: no marker, no rollup.
  await db.usageRollup.upsert({ where: { day: date }, create: { day: date }, update: { doneAt: new Date() } })
  return events.length + searches.length
}

/** The days still to roll up: after the last done one (or from the first raw data) up to `yesterday`. */
export async function daysToRoll(
  db: Pick<Db, 'usageRollup' | 'usageEvent' | 'usageSearch'>,
  yesterday: string,
  maxDays: number,
): Promise<string[]> {
  const last = await lastRolledDay(db)
  let from: string
  if (last) {
    from = addDays(last, 1)
  } else {
    const [firstEvent, firstSearch] = await Promise.all([
      db.usageEvent.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      db.usageSearch.findFirst({ orderBy: { day: 'asc' }, select: { day: true } }),
    ])
    const candidates = [
      firstEvent ? cairoDay(firstEvent.createdAt) : null,
      firstSearch ? dateToDay(firstSearch.day) : null,
    ].filter((d): d is string => !!d)
    if (!candidates.length) return []
    from = candidates.sort()[0]
  }
  const days: string[] = []
  for (let d = from; d <= yesterday && days.length < maxDays; d = addDays(d, 1)) days.push(d)
  return days
}
