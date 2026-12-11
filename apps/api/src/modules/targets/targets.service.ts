import { Injectable, NotFoundException } from '@nestjs/common'
import { BusinessRole, ChangeSource, MembershipStatus, PlaceSource, Prisma, UsageKind } from '@prisma/client'
import {
  TARGETS_PLACE_TYPES,
  TARGETS_WINDOW_DAYS,
  TARGET_BETA_INSTALLS_MAX,
  TARGET_BETA_INSTALLS_MIN,
  TARGET_CLAIMED_PERCENT,
  TARGET_VERIFIED_PERCENT,
  type PlanTargetsReport,
  type TargetShare,
  type TargetsPlaceType,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { addDays, cairoDay, dayToDate } from '../usage/cairo-day'

const DAY_MS = 86_400_000
const ACTION_KINDS = [UsageKind.CALL, UsageKind.WHATSAPP, UsageKind.DIRECTIONS] as const

const share = (count: number, total: number, targetPercent: number): TargetShare => {
  const percent = total > 0 ? Math.round((count / total) * 1000) / 10 : null
  return { count, total, percent, targetPercent, met: percent !== null && percent >= targetPercent }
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

    const [byType, verifiedCount, claimedCount, doctors, ownerChanges, ownerPlaces, events, searches, installs] =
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
      ])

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
    }
  }
}
