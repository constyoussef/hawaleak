import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { BranchStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { changeBranchStatus } from '../business/lifecycle'
import { audit, lockBusiness } from '../business/memberships'
import { JobRunner } from './job-runner'
import { SYSTEM } from './claim-info-timeout.job'

const BATCH = 200

/**
 * A branch that was temporarily closed reopens by itself once its
 * `reopensAt` has passed. Branches of a business go through
 * `changeBranchStatus` (the one writer); a place with no business yet
 * (legacy rows) is reopened directly, with the same audit row. Each is
 * re-checked under lock, so an owner who just extended the closure or
 * reopened it by hand is left alone; a branch of an archived business is
 * skipped.
 */
@Injectable()
export class BranchReopenJob {
  static readonly NAME = 'branch-reopen'
  private readonly log = new Logger(BranchReopenJob.name)

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('0 * * * *', { name: BranchReopenJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(BranchReopenJob.NAME, () => this.work())
  }

  async work(now = new Date()): Promise<number> {
    const due = await this.prisma.place.findMany({
      where: { branchStatus: BranchStatus.TEMPORARILY_CLOSED, reopensAt: { lte: now } },
      orderBy: { reopensAt: 'asc' },
      take: BATCH,
      select: { id: true, businessId: true },
    })
    let reopened = 0
    for (const p of due) {
      try {
        const done = await this.prisma.$transaction(async (tx) => {
          // Same lock order as changeBranchStatus: business, then place.
          if (p.businessId) await lockBusiness(tx, p.businessId)
          await tx.$executeRaw`SELECT id FROM "Place" WHERE id = ${p.id} FOR UPDATE`
          const cur = await tx.place.findUnique({
            where: { id: p.id },
            select: { branchStatus: true, reopensAt: true, businessId: true },
          })
          if (
            !cur ||
            cur.businessId !== p.businessId ||
            cur.branchStatus !== BranchStatus.TEMPORARILY_CLOSED ||
            !cur.reopensAt ||
            cur.reopensAt > now
          )
            return false
          if (p.businessId) {
            await changeBranchStatus(tx, {
              businessId: p.businessId,
              placeId: p.id,
              to: BranchStatus.ACTIVE,
              actor: SYSTEM,
              reason: 'reopening date reached',
            })
          } else {
            await tx.place.update({
              where: { id: p.id },
              data: { branchStatus: BranchStatus.ACTIVE, reopensAt: null },
            })
            await audit(
              tx,
              SYSTEM,
              'branch.status_changed',
              { type: 'Place', id: p.id },
              {
                before: { branchStatus: cur.branchStatus, reopensAt: cur.reopensAt },
                after: { branchStatus: BranchStatus.ACTIVE, reopensAt: null },
                reason: 'reopening date reached',
              },
            )
          }
          return true
        })
        if (done) reopened++
      } catch (e) {
        if (e instanceof ConflictException || e instanceof NotFoundException) {
          this.log.debug(`place ${p.id} skipped: ${e.message}`)
          continue
        }
        throw e
      }
    }
    return reopened
  }
}
