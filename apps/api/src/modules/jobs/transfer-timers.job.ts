import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import * as Sentry from '@sentry/nestjs'
import { TransferStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { cancelTransfer, completeTransfer } from '../transfers/transfer-ops'
import { requestExpiryMs } from '../transfers/transfer-transitions'
import { SYSTEM } from './claim-info-timeout.job'
import { JobRunner } from './job-runner'

export const TRANSFER_EXPIRED_REASON = 'Not accepted within 7 days'
const BATCH = 200

/**
 * Ownership transfer timers (P2.9, hourly): a REQUESTED transfer nobody
 * accepted for 7 days is CANCELLED; an ACCEPTED one whose cooling-off ended
 * without an objection is completed (or turned into a dispute if the Owner
 * changed meanwhile). Both go through the same guarded functions as the
 * routes, under the business lock, so a person acting at the same moment
 * wins cleanly and a second run finds nothing to do. One transfer failing
 * does not stop the others; the run is then recorded as failed.
 */
@Injectable()
export class TransferTimersJob {
  static readonly NAME = 'transfer-timers'
  private readonly log = new Logger(TransferTimersJob.name)

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('20 * * * *', { name: TransferTimersJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(TransferTimersJob.NAME, () => this.work())
  }

  async work(now = new Date()): Promise<number> {
    let handled = 0
    const failures: string[] = []
    const attempt = async (id: string, fn: () => Promise<boolean>) => {
      try {
        if (await fn()) handled++
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        // A transfer a person just moved (409) or removed (404) is not a failure.
        const status = (e as { getStatus?: () => number }).getStatus?.()
        if (status === 409 || status === 404) {
          this.log.debug(`transfer ${id} skipped: ${msg}`)
          return
        }
        this.log.error(`transfer ${id}: ${msg}`)
        Sentry.captureException(e)
        failures.push(`${id}: ${msg}`)
      }
    }

    const stale = await this.prisma.ownershipTransfer.findMany({
      where: {
        status: TransferStatus.REQUESTED,
        createdAt: { lt: new Date(now.getTime() - requestExpiryMs()) },
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: { id: true },
    })
    for (const t of stale)
      await attempt(t.id, async () => {
        await this.prisma.$transaction((tx) =>
          cancelTransfer(tx, t.id, 'expire', {
            actor: SYSTEM,
            reason: TRANSFER_EXPIRED_REASON,
            requireStatus: [TransferStatus.REQUESTED],
          }),
        )
        return true
      })

    const due = await this.prisma.ownershipTransfer.findMany({
      where: { status: TransferStatus.ACCEPTED, completesAt: { lte: now } },
      orderBy: { completesAt: 'asc' },
      take: BATCH,
      select: { id: true },
    })
    for (const t of due)
      await attempt(t.id, async () => {
        const result = await this.prisma.$transaction((tx) =>
          completeTransfer(tx, t.id, {
            actor: SYSTEM,
            reason: 'Cooling-off ended without an objection',
            requireStatus: [TransferStatus.ACCEPTED],
          }),
        )
        return result !== 'ALREADY_COMPLETED'
      })

    if (failures.length) throw new Error(`${failures.length} transfer(s) failed: ${failures.slice(0, 3).join('; ')}`)
    return handled
  }
}
