import { Injectable } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PrismaService } from '../../prisma.service'
import { JobRunner } from './job-runner'

/**
 * Login codes (ADR-075) also count the daily sends per email, IP and device,
 * so a row is kept this long past its 10-minute expiry before it goes.
 */
export const LOGIN_CODE_KEEP_MS = 24 * 3_600_000

/** Hourly: removes login codes that expired more than 24 h ago. */
@Injectable()
export class LoginCodeCleanupJob {
  static readonly NAME = 'login-code-cleanup'

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('15 * * * *', { name: LoginCodeCleanupJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(LoginCodeCleanupJob.NAME, () => this.work())
  }

  /** Returns how many rows it deleted. Re-running finds nothing new. */
  async work(now = new Date()): Promise<number> {
    const res = await this.prisma.loginCode.deleteMany({
      where: { expiresAt: { lt: new Date(now.getTime() - LOGIN_CODE_KEEP_MS) } },
    })
    return res.count
  }
}
