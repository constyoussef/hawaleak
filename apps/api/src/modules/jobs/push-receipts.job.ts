import { Injectable } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PushService } from '../push/push.service'
import { JobRunner } from './job-runner'

/** Every 15 minutes: reads Expo receipts for sent pushes and drops tickets older than 24 h. */
@Injectable()
export class PushReceiptsJob {
  static readonly NAME = 'push-receipts'

  constructor(
    private readonly runner: JobRunner,
    private readonly push: PushService,
  ) {}

  @Cron('*/15 * * * *', { name: PushReceiptsJob.NAME })
  async tick() {
    await this.runner.run(PushReceiptsJob.NAME, () => this.work())
  }

  work(now = new Date()): Promise<number> {
    return this.push.processReceipts(now)
  }
}
