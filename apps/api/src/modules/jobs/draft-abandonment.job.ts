import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { BusinessStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { transitionBusiness } from '../business/lifecycle'
import { JobRunner } from './job-runner'
import { SYSTEM } from './claim-info-timeout.job'

export const DRAFT_ABANDONED_DAYS = 90
const BATCH = 200

/**
 * DRAFT businesses untouched for 90 days are archived through the one
 * lifecycle writer (the system may only do DRAFT to ARCHIVED). One
 * transaction per business; a version conflict (someone just edited it) or
 * a vanished row is skipped, and a second run finds nothing.
 */
@Injectable()
export class DraftAbandonmentJob {
  static readonly NAME = 'draft-abandonment'
  private readonly log = new Logger(DraftAbandonmentJob.name)

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('20 3 * * *', { name: DraftAbandonmentJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(DraftAbandonmentJob.NAME, () => this.work())
  }

  async work(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - DRAFT_ABANDONED_DAYS * 86_400_000)
    const stale = await this.prisma.business.findMany({
      where: { status: BusinessStatus.DRAFT, updatedAt: { lt: cutoff } },
      orderBy: { updatedAt: 'asc' },
      take: BATCH,
      select: { id: true, version: true },
    })
    let archived = 0
    for (const b of stale) {
      try {
        await this.prisma.$transaction((tx) =>
          transitionBusiness(tx, {
            businessId: b.id,
            version: b.version,
            change: { kind: 'status', to: BusinessStatus.ARCHIVED },
            actor: SYSTEM,
            reason: 'abandoned draft',
          }),
        )
        archived++
      } catch (e) {
        if (e instanceof ConflictException || e instanceof NotFoundException) {
          this.log.debug(`business ${b.id} skipped: ${e.message}`)
          continue
        }
        throw e
      }
    }
    return archived
  }
}
