import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PrismaService } from '../../prisma.service'
import { aiEnabled } from '../ai/ai-enabled.guard'
import { AiGatewayService } from '../ai/ai-gateway.service'
import { JobRunner } from './job-runner'

/** Accounts deleted in the last 7 days are re-checked; the FastAPI delete is idempotent (204 with nothing left). */
export const AI_RECONCILE_DAYS = 7
const BATCH = 500

/**
 * Daily safety net for account deletion (database-design.md section 9): if the
 * AI service was down for longer than the delete call's three tries, this
 * repeats the call for every recently deleted account. Needs no table.
 * Does nothing while `AI` is off.
 */
@Injectable()
export class AiUserDataReconcileJob {
  static readonly NAME = 'ai-user-data-reconcile'
  private readonly log = new Logger(AiUserDataReconcileJob.name)

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
    private readonly ai: AiGatewayService,
  ) {}

  @Cron('30 3 * * *', {
    name: AiUserDataReconcileJob.NAME,
    timeZone: 'Africa/Cairo',
  })
  async tick() {
    if (!aiEnabled()) return
    await this.runner.run(AiUserDataReconcileJob.NAME, () => this.work())
  }

  async work(now = new Date()): Promise<number> {
    const since = new Date(now.getTime() - AI_RECONCILE_DAYS * 86_400_000)
    const users = await this.prisma.user.findMany({
      where: { deletedAt: { gte: since } },
      orderBy: { deletedAt: 'asc' },
      take: BATCH,
      select: { id: true },
    })
    let failed = 0
    for (const u of users) if (!(await this.ai.deleteUserData(u.id))) failed++
    if (failed)
      throw new Error(`${failed} of ${users.length} AI data deletions failed`)
    this.log.debug(`${users.length} accounts checked`)
    return users.length
  }
}
