import { Injectable } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { DeliveryDispatchService } from '../riders/delivery-dispatch.service'
import { ridersEnabled } from '../riders/riders-enabled.guard'
import { JobRunner } from './job-runner'

/**
 * Delivery offers that ran out become EXPIRED and their request goes back to
 * staff (delivery-plan 9.2 row 4). Every minute; the same expiry is also
 * checked lazily when a request or a rider's offers are read. Does nothing
 * (and leaves no JobRun row) while the `RIDERS` flag is off.
 */
@Injectable()
export class DeliveryOfferExpiryJob {
  static readonly NAME = 'delivery-offer-expiry'

  constructor(
    private readonly runner: JobRunner,
    private readonly dispatch: DeliveryDispatchService,
  ) {}

  @Cron('* * * * *', { name: DeliveryOfferExpiryJob.NAME })
  async tick() {
    if (!ridersEnabled()) return
    await this.runner.run(DeliveryOfferExpiryJob.NAME, () => this.work())
  }

  work(now = new Date()): Promise<number> {
    return this.dispatch.expireDue({ now })
  }
}
