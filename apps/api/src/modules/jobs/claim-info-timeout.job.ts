import { Injectable } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { ClaimStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { type Actor, audit } from '../business/memberships'
import { reopenDraftIfNoOpenClaim } from '../claims/reopen-draft'
import { JobRunner } from './job-runner'

export const CLAIM_INFO_TIMEOUT_DAYS = 14
export const SYSTEM: Actor = { id: null, domain: 'system' }
const BATCH = 200

/**
 * A claim waiting for the claimant's extra information for 14 days is
 * withdrawn. The status check in the update keeps it race-safe: a claimant
 * who answered in the meantime (status changed) is left alone, and a second
 * run finds nothing.
 */
@Injectable()
export class ClaimInfoTimeoutJob {
  static readonly NAME = 'claim-info-timeout'

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('10 3 * * *', { name: ClaimInfoTimeoutJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(ClaimInfoTimeoutJob.NAME, () => this.work())
  }

  async work(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - CLAIM_INFO_TIMEOUT_DAYS * 86_400_000)
    const stale = await this.prisma.claimRequest.findMany({
      where: { status: ClaimStatus.MORE_INFO_REQUIRED, updatedAt: { lt: cutoff } },
      orderBy: { updatedAt: 'asc' },
      take: BATCH,
      select: { id: true, businessId: true },
    })
    let withdrawn = 0
    for (const { id, businessId } of stale) {
      const done = await this.prisma.$transaction(async (tx) => {
        const res = await tx.claimRequest.updateMany({
          where: {
            id,
            status: ClaimStatus.MORE_INFO_REQUIRED,
            updatedAt: { lt: cutoff },
          },
          data: { status: ClaimStatus.WITHDRAWN, reason: 'info-timeout', decidedAt: now },
        })
        if (res.count !== 1) return false
        await reopenDraftIfNoOpenClaim(tx, businessId)
        await audit(
          tx,
          SYSTEM,
          'claim.withdrawn',
          { type: 'ClaimRequest', id },
          {
            before: { status: ClaimStatus.MORE_INFO_REQUIRED },
            after: { status: ClaimStatus.WITHDRAWN },
            reason: 'info-timeout',
          },
        )
        return true
      })
      if (done) withdrawn++
    }
    return withdrawn
  }
}
