import { BadRequestException, Injectable } from '@nestjs/common'
import { Prisma, UsageKind } from '@prisma/client'
import {
  USAGE_MIN_TERM_COUNT,
  USAGE_SUMMARY_MAX_DAYS,
  type UsageDayTotals,
  type UsageSummary,
  type UsageTopPlace,
  type UsageTopSearch,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { addDays, cairoDay, cairoDayRange, cairoDayStart, daysBetween, dateToDay, dayToDate, isDay } from './cairo-day'
import { lastRolledDay } from './usage-rollup'

const TOP_N = 10
const TOP_SEARCHES = 20
const PLACE_KINDS = [UsageKind.PLACE_VIEW, UsageKind.CALL, UsageKind.WHATSAPP, UsageKind.DIRECTIONS] as const

const zeroCounts = (): Record<UsageKind, number> =>
  Object.fromEntries(Object.values(UsageKind).map((k) => [k, 0])) as Record<UsageKind, number>

interface RawDayRow {
  day: Date | string
  kind: UsageKind
  placeId: string | null
  count: number
}

/**
 * The admin read side of usage (ADR-049). Finished days come from the
 * permanent totals; days after the last rollup (today, or any the job has
 * not reached yet) come from the raw rows, so the numbers are never behind.
 * Never returns an install ID, and lists a search term only when at least
 * 3 searches used it, so one person's unusual search is not shown.
 */
@Injectable()
export class UsageSummaryService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(
    query: { from?: string; to?: string; areaId?: string },
    now = new Date(),
  ): Promise<UsageSummary> {
    const today = cairoDay(now)
    const to = query.to ?? today
    const from = query.from ?? addDays(to, -29)
    if (!isDay(from) || !isDay(to)) throw new BadRequestException('from and to must be days, YYYY-MM-DD')
    if (to > today) throw new BadRequestException('to is in the future')
    if (from > to) throw new BadRequestException('from is after to')
    if (daysBetween(from, to) + 1 > USAGE_SUMMARY_MAX_DAYS) {
      throw new BadRequestException(`the range is at most ${USAGE_SUMMARY_MAX_DAYS} days`)
    }
    const areaId = query.areaId || null
    const area = areaId ? { areaId } : {}

    // Days up to `rolled` are in the permanent totals; the rest are read raw.
    const rolled = await lastRolledDay(this.prisma)
    const hasDaily = !!rolled && rolled >= from
    const dailyTo = rolled && rolled < to ? rolled : to
    const rawFrom = rolled && addDays(rolled, 1) > from ? addDays(rolled, 1) : from
    const hasRaw = rawFrom <= to

    const days = new Map<string, UsageDayTotals>()
    for (let d = from; d <= to; d = addDays(d, 1)) {
      days.set(d, { day: d, counts: zeroCounts(), searches: 0, zeroResultSearches: 0, uniqueInstalls: null })
    }
    const placeTotals = new Map<string, number>() // `${kind}|${placeId}`

    if (hasDaily) {
      const where = { day: { gte: dayToDate(from), lte: dayToDate(dailyTo) }, ...area }
      const [perKind, perPlace, searchDays] = await Promise.all([
        this.prisma.usageDaily.groupBy({ by: ['day', 'kind'], where, _sum: { count: true } }),
        this.prisma.usageDaily.groupBy({
          by: ['placeId', 'kind'],
          where: { ...where, kind: { in: [...PLACE_KINDS] }, placeId: { not: null } },
          _sum: { count: true },
        }),
        this.prisma.usageSearchDaily.groupBy({ by: ['day'], where, _sum: { searches: true, zeroResults: true } }),
      ])
      for (const r of perKind) {
        const d = days.get(dateToDay(r.day))
        if (d) d.counts[r.kind] += r._sum.count ?? 0
      }
      for (const r of perPlace) addTo(placeTotals, `${r.kind}|${r.placeId}`, r._sum.count ?? 0)
      for (const r of searchDays) {
        const d = days.get(dateToDay(r.day))
        if (d) {
          d.searches += r._sum.searches ?? 0
          d.zeroResultSearches += r._sum.zeroResults ?? 0
        }
      }
    }

    if (hasRaw) {
      const start = cairoDayStart(rawFrom)
      const end = cairoDayRange(to).end
      const [rows, searchDays, zeroDays] = await Promise.all([
        this.prisma.$queryRaw<RawDayRow[]>`
          SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::date AS "day",
                 "kind"::text AS "kind", "placeId", COUNT(*)::int AS "count"
          FROM "UsageEvent"
          WHERE "createdAt" >= ${start}::timestamp AND "createdAt" < ${end}::timestamp ${areaClause(areaId)}
          GROUP BY 1, 2, 3`,
        this.prisma.usageSearch.groupBy({
          by: ['day'],
          where: { day: { gte: dayToDate(rawFrom), lte: dayToDate(to) }, ...area },
          _count: { _all: true },
        }),
        this.prisma.usageSearch.groupBy({
          by: ['day'],
          where: { day: { gte: dayToDate(rawFrom), lte: dayToDate(to) }, resultCount: 0, ...area },
          _count: { _all: true },
        }),
      ])
      for (const r of rows) {
        const d = days.get(typeof r.day === 'string' ? r.day.slice(0, 10) : dateToDay(r.day))
        if (d) d.counts[r.kind] += r.count
        if (r.placeId && (PLACE_KINDS as readonly string[]).includes(r.kind)) addTo(placeTotals, `${r.kind}|${r.placeId}`, r.count)
      }
      for (const r of searchDays) {
        const d = days.get(dateToDay(r.day))
        if (d) d.searches += r._count._all
      }
      for (const r of zeroDays) {
        const d = days.get(dateToDay(r.day))
        if (d) d.zeroResultSearches += r._count._all
      }
    }

    const first = await this.prisma.usageEvent.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } })
    const firstDay = first ? cairoDay(first.createdAt) : null
    const [uniqueInstalls, , topPlaces, search] = await Promise.all([
      this.uniqueInstalls(from, to, areaId, firstDay),
      this.fillDailyInstalls(days, from, to, areaId, firstDay),
      this.topPlaces(placeTotals),
      this.topSearches(from, to, areaId),
    ])
    return {
      from,
      to,
      areaId,
      days: [...days.values()],
      uniqueInstalls,
      topPlaces,
      ...search,
      minTermCount: USAGE_MIN_TERM_COUNT,
    }
  }

  /** Distinct phones over the days raw events still cover, and whether the range reaches past them. */
  private async uniqueInstalls(
    from: string,
    to: string,
    areaId: string | null,
    firstDay: string | null,
  ): Promise<UsageSummary['uniqueInstalls']> {
    const effFrom = firstDay && firstDay > from ? firstDay : from
    // Days before the first raw event that still have totals: the count misses them.
    if (!firstDay || effFrom > to) {
      const totals = await this.prisma.usageDaily.count({ where: { day: { gte: dayToDate(from), lte: dayToDate(to) } } })
      return {
        count: null,
        from: null,
        to: null,
        partial: totals > 0,
        note: totals > 0 ? 'No raw events exist in this range (they are deleted after 90 days); only totals are available.' : null,
      }
    }
    const older =
      effFrom > from
        ? await this.prisma.usageDaily.count({ where: { day: { gte: dayToDate(from), lt: dayToDate(effFrom) } } })
        : 0
    const partial = older > 0
    const rows = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(DISTINCT "installId")::int AS "n"
      FROM "UsageEvent"
      WHERE "createdAt" >= ${cairoDayStart(effFrom)}::timestamp AND "createdAt" < ${cairoDayRange(to).end}::timestamp ${areaClause(areaId)}`
    return {
      count: rows[0]?.n ?? 0,
      from: effFrom,
      to,
      partial,
      note: partial
        ? `Counted from ${effFrom}: raw events are deleted after 90 days, so earlier days only have totals.`
        : null,
    }
  }

  /**
   * Distinct phones per Cairo day, from raw events (the totals keep no install
   * ID). Days before the first raw event stay null (unknown, not zero).
   */
  private async fillDailyInstalls(
    days: Map<string, UsageDayTotals>,
    from: string,
    to: string,
    areaId: string | null,
    firstDay: string | null,
  ): Promise<void> {
    if (!firstDay) return
    const effFrom = firstDay > from ? firstDay : from
    if (effFrom > to) return
    const rows = await this.prisma.$queryRaw<{ day: Date | string; n: number }[]>`
      SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::date AS "day",
             COUNT(DISTINCT "installId")::int AS "n"
      FROM "UsageEvent"
      WHERE "createdAt" >= ${cairoDayStart(effFrom)}::timestamp AND "createdAt" < ${cairoDayRange(to).end}::timestamp ${areaClause(areaId)}
      GROUP BY 1`
    for (let d = effFrom; d <= to; d = addDays(d, 1)) {
      const day = days.get(d)
      if (day) day.uniqueInstalls = 0
    }
    for (const r of rows) {
      const day = days.get(typeof r.day === 'string' ? r.day.slice(0, 10) : dateToDay(r.day))
      if (day) day.uniqueInstalls = r.n
    }
  }

  private async topPlaces(totals: Map<string, number>): Promise<UsageSummary['topPlaces']> {
    const ranked = Object.fromEntries(
      PLACE_KINDS.map((kind) => [
        kind,
        [...totals]
          .filter(([k]) => k.startsWith(`${kind}|`))
          .map(([k, count]) => ({ placeId: k.slice(kind.length + 1), count }))
          .sort((a, b) => b.count - a.count || a.placeId.localeCompare(b.placeId))
          .slice(0, TOP_N),
      ]),
    ) as Record<(typeof PLACE_KINDS)[number], { placeId: string; count: number }[]>
    const ids = [...new Set(Object.values(ranked).flatMap((r) => r.map((p) => p.placeId)))]
    const places = ids.length
      ? await this.prisma.place.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, nameAr: true } })
      : []
    const byId = new Map(places.map((p) => [p.id, p]))
    const named = (r: { placeId: string; count: number }[]): UsageTopPlace[] =>
      r.flatMap((p) => {
        const place = byId.get(p.placeId)
        return place ? [{ placeId: p.placeId, name: place.name, nameAr: place.nameAr, count: p.count }] : []
      })
    return { PLACE_VIEW: named(ranked.PLACE_VIEW), CALL: named(ranked.CALL), WHATSAPP: named(ranked.WHATSAPP), DIRECTIONS: named(ranked.DIRECTIONS) }
  }

  /** Terms with at least 3 searches (counted as searches with no result for the second list). */
  private async topSearches(from: string, to: string, areaId: string | null) {
    const where = { day: { gte: dayToDate(from), lte: dayToDate(to) }, ...(areaId ? { areaId } : {}) }
    const top = async (extra: { resultCount?: number }): Promise<UsageTopSearch[]> => {
      const rows = await this.prisma.usageSearch.groupBy({
        by: ['words'],
        where: { ...where, ...extra },
        having: { words: { _count: { gte: USAGE_MIN_TERM_COUNT } } },
        _count: { words: true },
        orderBy: [{ _count: { words: 'desc' } }, { words: 'asc' }],
        take: TOP_SEARCHES,
      })
      // Belt and braces: never show a term under the minimum, whatever the query returned.
      return rows.map((r) => ({ words: r.words, count: r._count.words })).filter((r) => r.count >= USAGE_MIN_TERM_COUNT)
    }
    const [topSearches, topZeroResultSearches, first] = await Promise.all([
      top({}),
      top({ resultCount: 0 }),
      this.prisma.usageSearch.findFirst({ orderBy: { day: 'asc' }, select: { day: true } }),
    ])
    return { topSearches, topZeroResultSearches, searchWordsFrom: first ? dateToDay(first.day) : null }
  }
}

const addTo = (m: Map<string, number>, key: string, n: number) => m.set(key, (m.get(key) ?? 0) + n)
const areaClause = (areaId: string | null) => (areaId ? Prisma.sql`AND "areaId" = ${areaId}` : Prisma.empty)
