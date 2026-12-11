import { Injectable, NotFoundException } from '@nestjs/common'
import { BusinessRole, ChangeSource, MembershipStatus, PlaceSource, Prisma, UsageKind } from '@prisma/client'
import {
  TARGETS_COLLECTION_DAYS,
  TARGETS_PLACE_TYPES,
  TARGETS_WINDOW_DAYS,
  TARGET_BETA_INSTALLS_MAX,
  TARGET_BETA_INSTALLS_MIN,
  TARGET_CLAIMED_PERCENT,
  TARGET_VERIFIED_PERCENT,
  type PlanTargetsReport,
  type TargetsCollection,
  type TargetShare,
  type TargetsPlaceType,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { addDays, cairoDay, cairoDayStart, dayToDate } from '../usage/cairo-day'

const DAY_MS = 86_400_000
const ACTION_KINDS = [UsageKind.CALL, UsageKind.WHATSAPP, UsageKind.DIRECTIONS] as const

const share = (count: number, total: number, targetPercent: number): TargetShare => {
  const percent = total > 0 ? Math.round((count / total) * 1000) / 10 : null
  return { count, total, percent, targetPercent, met: percent !== null && percent >= targetPercent }
}

/** Saturday-to-Friday week (Egypt's work week) containing a Cairo day. */
export function cairoWeek(today: string): { from: string; to: string } {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay() // 0 Sunday .. 6 Saturday
  const from = addDays(today, -((dow + 1) % 7))
  return { from, to: addDays(from, 6) }
}

/** A collector's display name: the email's local part. Never the full email or the phone. */
export const collectorName = (email: string | null): string | null => {
  const local = email?.split('@')[0]?.trim()
  return local ? local : null
}

/**
 * The Week 13 plan-target figures for one area (docs/product/plan-3-months-faqous.md).
 * Everything is a count, a groupBy or one raw distinct count: no per-place loops.
 *
 * Definitions:
 * - Scope: places in the area whose `source` is not DEMO. That is the only
 *   demo/test marker the schema has (PlaceSource.DEMO), and the same filter
 *   the data-quality (QA) views use. No other flag was invented.
 * - "Verified hours + phone": `verifiedAt` is set (staff confirmed the entry),
 *   at least one structured weekly `PlaceHours` row exists (the legacy
 *   `openHours` text does not count), and `phone` is non-empty.
 * - "Claimed": the place's business has an ACTIVE membership with role OWNER
 *   (what a claim card or an approved claim creates, ADR-043). The legacy
 *   PlaceOwner table is not used: new claims do not write it.
 * - Owner updates: PlaceChange rows with `source = OWNER` in the last 30 days.
 * - Doctors: non-demo doctors with a practice at a place in the area.
 * - Field collection: "added" = `Place.createdAt`; the person is
 *   `Place.collectedBy` (set from the token on field create, null for places
 *   from imports or admin entry). Staff have no display-name column, so the
 *   name shown is the email's local part. Weeks run Saturday to Friday in
 *   Cairo time; days are Cairo days (ADR-049).
 * - Beta usage: raw UsageEvent rows (kept 90 days, so 30 days are complete).
 *   Searches carry no install ID (ADR-049), so actions per 100 searches is a
 *   ratio of two totals, not a funnel.
 */
@Injectable()
export class TargetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly areas: AreaService,
  ) {}

  async report(areaId?: string, now = new Date()): Promise<PlanTargetsReport> {
    const area = areaId ? (await this.areas.all()).find((a) => a.id === areaId) : await this.areas.defaultArea()
    if (!area) throw new NotFoundException('Unknown area')

    const since = new Date(now.getTime() - TARGETS_WINDOW_DAYS * DAY_MS)
    // Searches are stored by Cairo day; the window is the last 30 days including today.
    const searchFrom = dayToDate(addDays(cairoDay(now), -(TARGETS_WINDOW_DAYS - 1)))

    const scope: Prisma.PlaceWhereInput = { areaId: area.id, source: { not: PlaceSource.DEMO } }
    const verified: Prisma.PlaceWhereInput = {
      ...scope,
      verifiedAt: { not: null },
      hours: { some: {} },
      AND: [{ phone: { not: null } }, { phone: { not: '' } }],
    }
    const claimed: Prisma.PlaceWhereInput = {
      ...scope,
      business: { is: { memberships: { some: { role: BusinessRole.OWNER, status: MembershipStatus.ACTIVE } } } },
    }
    const ownerChange: Prisma.PlaceChangeWhereInput = {
      source: ChangeSource.OWNER,
      createdAt: { gte: since },
      place: { is: scope },
    }

    const today = cairoDay(now)
    const week = cairoWeek(today)
    const firstDay = addDays(today, -(TARGETS_COLLECTION_DAYS - 1))
    const windowStart = cairoDayStart(firstDay)
    const windowEnd = cairoDayStart(addDays(today, 1))
    const weekStart = cairoDayStart(week.from)
    const weekEnd = cairoDayStart(addDays(week.to, 1))

    const [byType, verifiedCount, claimedCount, doctors, ownerChanges, ownerPlaces, events, searches, installs, dayRows, collectors, verifiedThisWeek] =
      await Promise.all([
        this.prisma.place.groupBy({ by: ['type'], where: scope, _count: { _all: true } }),
        this.prisma.place.count({ where: verified }),
        this.prisma.place.count({ where: claimed }),
        this.prisma.doctor.count({
          where: {
            source: { not: PlaceSource.DEMO },
            practices: { some: { place: { is: scope } } },
          },
        }),
        this.prisma.placeChange.count({ where: ownerChange }),
        this.prisma.placeChange.groupBy({ by: ['placeId'], where: ownerChange }),
        this.prisma.usageEvent.groupBy({
          by: ['kind'],
          where: { areaId: area.id, createdAt: { gte: since }, kind: { in: [...ACTION_KINDS] } },
          _count: { _all: true },
        }),
        this.prisma.usageSearch.count({ where: { areaId: area.id, day: { gte: searchFrom } } }),
        this.prisma.$queryRaw<{ n: number }[]>`
          SELECT COUNT(DISTINCT "installId")::int AS "n"
          FROM "UsageEvent"
          WHERE "areaId" = ${area.id} AND "createdAt" >= ${since}`,
        this.prisma.$queryRaw<{ day: string; n: number }[]>`
          SELECT to_char((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::date, 'YYYY-MM-DD') AS "day",
                 COUNT(*)::int AS "n"
          FROM "Place"
          WHERE "areaId" = ${area.id} AND "source" <> 'DEMO'
            AND "createdAt" >= ${windowStart}::timestamp AND "createdAt" < ${windowEnd}::timestamp
          GROUP BY 1`,
        this.prisma.place.groupBy({
          by: ['collectedById'],
          where: { ...scope, createdAt: { gte: weekStart, lt: weekEnd } },
          _count: { _all: true },
        }),
        this.prisma.place.count({ where: { ...scope, verifiedAt: { gte: weekStart, lt: weekEnd } } }),
      ])

    const ids = collectors.map((c) => c.collectedById).filter((id): id is string => !!id)
    const people = ids.length
      ? await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } })
      : []
    const emailById = new Map(people.map((u) => [u.id, u.email]))
    const personCounts = new Map<string | null, number>()
    for (const c of collectors) {
      const name = c.collectedById ? collectorName(emailById.get(c.collectedById) ?? null) : null
      personCounts.set(name, (personCounts.get(name) ?? 0) + c._count._all)
    }
    const byPerson = [...personCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)

    const perDay = new Map(dayRows.map((r) => [r.day, r.n]))
    const byDay = Array.from({ length: TARGETS_COLLECTION_DAYS }, (_, i) => {
      const day = addDays(firstDay, i)
      return { day, count: perDay.get(day) ?? 0 }
    })
    // The week lies inside the 14 days, so this week's total is read off them.
    const addedThisWeek = byDay.filter((d) => d.day >= week.from && d.day <= week.to).reduce((s, d) => s + d.count, 0)
    const collection: TargetsCollection = { week, addedThisWeek, byDay, byPerson, verifiedThisWeek }

    const typeCounts = Object.fromEntries(TARGETS_PLACE_TYPES.map((t) => [t, 0])) as Record<TargetsPlaceType, number>
    let total = 0
    let other = 0
    for (const row of byType) {
      total += row._count._all
      if (row.type) typeCounts[row.type] += row._count._all
      else other += row._count._all
    }

    const actions = { CALL: 0, WHATSAPP: 0, DIRECTIONS: 0, total: 0 }
    for (const row of events) {
      actions[row.kind as 'CALL' | 'WHATSAPP' | 'DIRECTIONS'] = row._count._all
      actions.total += row._count._all
    }
    const installCount = installs[0]?.n ?? 0

    return {
      areaId: area.id,
      areaSlug: area.slug,
      generatedAt: now.toISOString(),
      windowDays: TARGETS_WINDOW_DAYS,
      places: { total, byType: typeCounts, other },
      doctors,
      verifiedHoursAndPhone: share(verifiedCount, total, TARGET_VERIFIED_PERCENT),
      claimed: share(claimedCount, total, TARGET_CLAIMED_PERCENT),
      ownerUpdates: { changes: ownerChanges, places: ownerPlaces.length },
      beta: {
        installs: installCount,
        targetInstallsMin: TARGET_BETA_INSTALLS_MIN,
        targetInstallsMax: TARGET_BETA_INSTALLS_MAX,
        installsMet: installCount >= TARGET_BETA_INSTALLS_MIN,
        searches,
        actions,
        actionsPer100Searches: searches > 0 ? Math.round((actions.total / searches) * 1000) / 10 : null,
      },
      collection,
    }
  }
}
