import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PrismaService } from '../../prisma.service'
import { addDays, cairoDay } from '../usage/cairo-day'
import { daysToRoll, rollUpDay } from '../usage/usage-rollup'
import { JobRunner } from './job-runner'

/** A run catches up at most this many missed days; the next run does the rest. */
export const USAGE_ROLLUP_MAX_DAYS = 100

/**
 * Nightly rollup of usage events and searches into the permanent daily
 * totals (ADR-049), for every finished Cairo day not yet done: yesterday,
 * and any day missed while the API was down or `JOBS=off`. One transaction
 * per day (rows and marker together), so a failure leaves the days so far
 * done and the failed one untouched; re-running changes nothing. It runs
 * before `usage-retention`, which refuses to delete a day without a marker.
 */
@Injectable()
export class UsageRollupJob {
  static readonly NAME = 'usage-rollup'
  private readonly log = new Logger(UsageRollupJob.name)

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('10 1 * * *', { name: UsageRollupJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(UsageRollupJob.NAME, () => this.work())
  }

  /** Returns how many days it rolled up. */
  async work(now = new Date()): Promise<number> {
    const yesterday = addDays(cairoDay(now), -1)
    const days = await daysToRoll(this.prisma, yesterday, USAGE_ROLLUP_MAX_DAYS)
    for (const day of days) {
      const rows = await this.prisma.$transaction((tx) => rollUpDay(tx, day))
      this.log.debug(`${day}: ${rows} total rows`)
    }
    return days.length
  }
}
