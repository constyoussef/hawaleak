import { Injectable } from '@nestjs/common'
import { Prisma, UsageKind } from '@prisma/client'
import type {
  BusinessInsightCounts,
  BusinessInsightDay,
  BusinessInsightDays,
  BusinessInsightHour,
  BusinessInsights,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { addDays, cairoDay, cairoDayRange, cairoDayStart, dateToDay, dayToDate } from '../usage/cairo-day'
import { lastRolledDay } from '../usage/usage-rollup'
import { BusinessAccess } from './business-access.service'

/** The four things a phone can do on a place's page, in the order the app shows them. */
const KINDS = [UsageKind.PLACE_VIEW, UsageKind.CALL, UsageKind.WHATSAPP, UsageKind.DIRECTIONS] as const
const KIND_LIST = Prisma.join(KINDS.map((k) => k as string))

const FIELD: Record<(typeof KINDS)[number], keyof BusinessInsightCounts> = {
  PLACE_VIEW: 'views',
  CALL: 'calls',
  WHATSAPP: 'whatsapp',
  DIRECTIONS: 'directions',
}

const zero = (): BusinessInsightCounts => ({ views: 0, calls: 0, whatsapp: 0, directions: 0 })
const isPlaceKind = (k: string): k is (typeof KINDS)[number] => k in FIELD

interface RawRow {
  day: Date | string
  kind: string
  count: number
}

/**
 * The shop front's numbers (business plan 4.2): views, calls, WhatsApp taps
 * and directions taps per Cairo day, unique phones, and by hour. Finished
 * days come from the permanent totals (`UsageDaily`); days the rollup has
 * not reached (today, always) come from the raw events, like the admin
 * summary. Unique phones and the by-hour split need raw events, which are
 * kept 90 days; the largest window is 30. Never returns an install ID.
 * Scoped to the caller's branches, and every number is a floor (phones that
 * opt out send nothing).
 */
@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccess,
  ) {}

  async insights(
    userId: string,
    businessId: string,
    days: BusinessInsightDays,
    now = new Date(),
  ): Promise<{ data: BusinessInsights }> {
    // A non-member, or a member without `business.view`, gets a 404.
    const m = await this.access.require(userId, businessId, 'business.view')
    const places = await this.prisma.place.findMany({
      where: { businessId, ...(m.placeIds.length ? { id: { in: m.placeIds } } : {}) },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    })
    const placeIds = places.map((p) => p.id)

    const to = cairoDay(now)
    const from = addDays(to, -(days - 1))
    const perDay = new Map<string, BusinessInsightDay>()
    for (let d = from; d <= to; d = addDays(d, 1)) perDay.set(d, { day: d, ...zero(), uniquePhones: 0 })
    const byHour: BusinessInsightHour[] = Array.from({ length: 24 }, (_, hour) => ({ hour, ...zero() }))
    let totalUnique = 0

    if (placeIds.length) {
      const ids = Prisma.join(placeIds)
      const rolled = await lastRolledDay(this.prisma)
      const dailyTo = rolled && rolled < to ? rolled : to
      const hasDaily = !!rolled && rolled >= from
      const rawFrom = rolled && addDays(rolled, 1) > from ? addDays(rolled, 1) : from
      const start = cairoDayStart(from)
      const end = cairoDayRange(to).end

      if (hasDaily) {
        const rows = await this.prisma.usageDaily.groupBy({
          by: ['day', 'kind'],
          where: { day: { gte: dayToDate(from), lte: dayToDate(dailyTo) }, placeId: { in: placeIds }, kind: { in: [...KINDS] } },
          _sum: { count: true },
        })
        for (const r of rows) add(perDay, dateToDay(r.day), r.kind, r._sum.count ?? 0)
      }
      if (rawFrom <= to) {
        const rows = await this.prisma.$queryRaw<RawRow[]>`
          SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::date AS "day",
                 "kind"::text AS "kind", COUNT(*)::int AS "count"
          FROM "UsageEvent"
          WHERE "createdAt" >= ${cairoDayStart(rawFrom)}::timestamp AND "createdAt" < ${end}::timestamp
            AND "placeId" IN (${ids}) AND "kind"::text IN (${KIND_LIST})
          GROUP BY 1, 2`
        for (const r of rows) add(perDay, dayKey(r.day), r.kind, r.count)
      }

      const [uniques, hours, total] = await Promise.all([
        this.prisma.$queryRaw<{ day: Date | string; n: number }[]>`
          SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::date AS "day",
                 COUNT(DISTINCT "installId")::int AS "n"
          FROM "UsageEvent"
          WHERE "createdAt" >= ${start}::timestamp AND "createdAt" < ${end}::timestamp
            AND "placeId" IN (${ids}) AND "kind"::text IN (${KIND_LIST})
          GROUP BY 1`,
        this.prisma.$queryRaw<{ hour: number; kind: string; count: number }[]>`
          SELECT EXTRACT(HOUR FROM (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo'))::int AS "hour",
                 "kind"::text AS "kind", COUNT(*)::int AS "count"
          FROM "UsageEvent"
          WHERE "createdAt" >= ${start}::timestamp AND "createdAt" < ${end}::timestamp
            AND "placeId" IN (${ids}) AND "kind"::text IN (${KIND_LIST})
          GROUP BY 1, 2`,
        this.prisma.$queryRaw<{ n: number }[]>`
          SELECT COUNT(DISTINCT "installId")::int AS "n"
          FROM "UsageEvent"
          WHERE "createdAt" >= ${start}::timestamp AND "createdAt" < ${end}::timestamp
            AND "placeId" IN (${ids}) AND "kind"::text IN (${KIND_LIST})`,
      ])
      for (const r of uniques) {
        const d = perDay.get(dayKey(r.day))
        if (d) d.uniquePhones = r.n
      }
      for (const r of hours) {
        const h = byHour[r.hour]
        if (h && isPlaceKind(r.kind)) h[FIELD[r.kind]] += r.count
      }
      totalUnique = total[0]?.n ?? 0
    }

    const daily = [...perDay.values()]
    const totals = daily.reduce(
      (t, d) => ({
        views: t.views + d.views,
        calls: t.calls + d.calls,
        whatsapp: t.whatsapp + d.whatsapp,
        directions: t.directions + d.directions,
        uniquePhones: totalUnique,
      }),
      { ...zero(), uniquePhones: 0 },
    )
    return { data: { businessId, days, from, to, floor: true, placeIds, totals, daily, byHour } }
  }
}

const dayKey = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : dateToDay(d))

function add(perDay: Map<string, BusinessInsightDay>, day: string, kind: string, n: number) {
  const d = perDay.get(day)
  if (d && isPlaceKind(kind)) d[FIELD[kind]] += n
}
