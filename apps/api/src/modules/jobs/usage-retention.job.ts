import { Injectable } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PrismaService } from '../../prisma.service'
import { addDays, cairoDay, cairoDayStart, dayToDate } from '../usage/cairo-day'
import { lastRolledDay } from '../usage/usage-rollup'
import { JobRunner } from './job-runner'

/** Raw events and search words are kept this many days (ADR-049). */
export const USAGE_RETENTION_DAYS = 90
const BATCH = 5_000
/** A run deletes at most BATCH x this many rows of each kind; the next run does the rest. */
const MAX_BATCHES = 100

/**
 * Deletes raw usage events and searches older than 90 days (ADR-049), in
 * batches, never past the last rolled-up day: a day whose rollup has not
 * finished keeps its raw rows, however old, so the totals can still be made.
 * Re-running finds nothing new. The cutoff is a Cairo midnight, so what
 * stays is whole days.
 */
@Injectable()
export class UsageRetentionJob {
  static readonly NAME = 'usage-retention'

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('40 3 * * *', { name: UsageRetentionJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(UsageRetentionJob.NAME, () => this.work())
  }

  /** Returns how many rows it deleted. */
  async work(now = new Date()): Promise<number> {
    const rolled = await lastRolledDay(this.prisma)
    if (!rolled) return 0 // nothing rolled up yet: nothing may go
    // Delete days before `firstKept`: older than the window, and already rolled up.
    const firstKept = [addDays(cairoDay(now), -USAGE_RETENTION_DAYS), addDays(rolled, 1)].sort()[0]
    const before = cairoDayStart(firstKept)

    let deleted = 0
    for (let i = 0; i < MAX_BATCHES; i++) {
      const ids = await this.prisma.usageEvent.findMany({
        where: { createdAt: { lt: before } },
        orderBy: { createdAt: 'asc' },
        take: BATCH,
        select: { id: true },
      })
      if (!ids.length) break
      const res = await this.prisma.usageEvent.deleteMany({ where: { id: { in: ids.map((r) => r.id) } } })
      deleted += res.count
      if (ids.length < BATCH) break
    }
    for (let i = 0; i < MAX_BATCHES; i++) {
      const ids = await this.prisma.usageSearch.findMany({
        where: { day: { lt: dayToDate(firstKept) } },
        take: BATCH,
        select: { id: true },
      })
      if (!ids.length) break
      const res = await this.prisma.usageSearch.deleteMany({ where: { id: { in: ids.map((r) => r.id) } } })
      deleted += res.count
      if (ids.length < BATCH) break
    }
    return deleted
  }
}
