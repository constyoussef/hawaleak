import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PlanItemStatus, type PlanItem as PlanItemRow, type Prisma } from '@prisma/client'
import {
  PLAN_SECTIONS,
  TARGET_BETA_INSTALLS_MIN,
  TARGET_CLAIMED_PERCENT,
  TARGET_VERIFIED_PERCENT,
  TARGET_WEEK_DEFAULT,
  type PlanChecklist,
  type PlanItem,
  type PlanMetric,
  type PlanMetricValue,
  type PlanTargetsReport,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { TargetsService } from '../targets/targets.service'
import { cairoDay, dayToDate, isDay } from '../usage/cairo-day'
import type { CreatePlanItemDto, UpdatePlanItemDto } from './dto/plan.dto'

const SECTION_RANK = new Map<string, number>(PLAN_SECTIONS.map((s, i) => [s, i]))
const SORT_STEP = 10

/** The live value of a metric from one targets report. Percentages are 0..100; null when there is no data. */
export function metricValue(metric: PlanMetric, r: PlanTargetsReport): PlanMetricValue {
  switch (metric) {
    case 'PLACES_COLLECTED':
      return { metric, value: r.places.total, unit: 'count', target: null }
    case 'VERIFIED_HOURS_PHONE_PCT':
      return { metric, value: r.verifiedHoursAndPhone.percent, unit: 'percent', target: TARGET_VERIFIED_PERCENT }
    case 'CLAIMED_PCT':
      return { metric, value: r.claimed.percent, unit: 'percent', target: TARGET_CLAIMED_PERCENT }
    case 'BETA_INSTALLS':
      return { metric, value: r.beta.installs, unit: 'count', target: TARGET_BETA_INSTALLS_MIN }
    case 'ADDED_THIS_WEEK':
      return { metric, value: r.collection.addedThisWeek, unit: 'count', target: TARGET_WEEK_DEFAULT }
  }
}

const dayOf = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null)

function toItem(row: PlanItemRow, live: PlanTargetsReport | null): PlanItem {
  return {
    id: row.id,
    section: row.section,
    titleAr: row.titleAr,
    titleEn: row.titleEn,
    owner: row.owner,
    dueDate: dayOf(row.dueDate),
    status: row.status,
    note: row.note,
    metric: row.metric,
    sortOrder: row.sortOrder,
    doneAt: row.doneAt ? row.doneAt.toISOString() : null,
    updatedById: row.updatedById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    metricValue: row.metric && live ? metricValue(row.metric, live) : null,
  }
}

/** A `YYYY-MM-DD` day as the `@db.Date` value; null or undefined clears it. */
function toDate(day: string | null | undefined): Date | null {
  if (day === null || day === undefined) return null
  if (!isDay(day)) throw new BadRequestException('dueDate must be a real day, YYYY-MM-DD')
  return dayToDate(day)
}

@Injectable()
export class PlanService {
  private readonly log = new Logger(PlanService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: TargetsService,
  ) {}

  /** Items by section order, then `sortOrder`; the summary counts overdue against today in Cairo. */
  async list(now = new Date()): Promise<PlanChecklist> {
    const rows = await this.prisma.planItem.findMany({ orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }] })
    rows.sort(
      (a, b) => (SECTION_RANK.get(a.section) ?? 99) - (SECTION_RANK.get(b.section) ?? 99) || a.sortOrder - b.sortOrder,
    )

    // One targets report per request, and only when an item needs it. The checklist
    // still loads without the figures if the report fails.
    let live: PlanTargetsReport | null = null
    if (rows.some((r) => r.metric)) {
      try {
        live = await this.targets.report(undefined, now)
      } catch (err) {
        this.log.warn(`targets report unavailable: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    const today = cairoDay(now)
    const items = rows.map((r) => toItem(r, live))
    const summary = {
      total: items.length,
      done: items.filter((i) => i.status === PlanItemStatus.DONE).length,
      inProgress: items.filter((i) => i.status === PlanItemStatus.IN_PROGRESS).length,
      overdue: items.filter((i) => i.status !== PlanItemStatus.DONE && i.dueDate !== null && i.dueDate < today).length,
    }
    return { today, items, summary }
  }

  async create(userId: string, dto: CreatePlanItemDto): Promise<PlanItem> {
    const dueDate = toDate(dto.dueDate)
    const last = await this.prisma.planItem.aggregate({ _max: { sortOrder: true } })
    const row = await this.prisma.planItem.create({
      data: {
        section: dto.section,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        owner: dto.owner ?? null,
        dueDate,
        note: dto.note ?? null,
        metric: dto.metric ?? null,
        sortOrder: (last._max.sortOrder ?? 0) + SORT_STEP,
        updatedById: userId,
      },
    })
    return toItem(row, null)
  }

  /** Setting DONE stamps `doneAt`; leaving DONE clears it; DONE to DONE keeps the first stamp. */
  async update(userId: string, id: string, dto: UpdatePlanItemDto, now = new Date()): Promise<PlanItem> {
    const current = await this.prisma.planItem.findUnique({ where: { id } })
    if (!current) throw new NotFoundException('Plan item not found')

    const data: Prisma.PlanItemUncheckedUpdateInput = { updatedById: userId }
    if (dto.titleAr !== undefined) data.titleAr = dto.titleAr
    if (dto.titleEn !== undefined) data.titleEn = dto.titleEn
    if (dto.owner !== undefined) data.owner = dto.owner
    if (dto.note !== undefined) data.note = dto.note
    if (dto.dueDate !== undefined) data.dueDate = toDate(dto.dueDate)
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder
    if (dto.status !== undefined) {
      data.status = dto.status
      if (dto.status === PlanItemStatus.DONE) {
        if (current.status !== PlanItemStatus.DONE) data.doneAt = now
      } else {
        data.doneAt = null
      }
    }

    const row = await this.prisma.planItem.update({ where: { id }, data })
    return toItem(row, null)
  }

  async remove(id: string): Promise<void> {
    const res = await this.prisma.planItem.deleteMany({ where: { id } })
    if (res.count === 0) throw new NotFoundException('Plan item not found')
  }
}
