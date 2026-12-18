import { Module } from '@nestjs/common'
import { ScheduleModule } from '@nestjs/schedule'
import { AiModule } from '../ai/ai.module'
import { ClaimsModule } from '../claims/claims.module'
import { PushModule } from '../push/push.module'
import { RidersModule } from '../riders/riders.module'
import { AiUserDataReconcileJob } from './ai-user-data-reconcile.job'
import { BranchReopenJob } from './branch-reopen.job'
import { ClaimInfoTimeoutJob } from './claim-info-timeout.job'
import { DeliveryOfferExpiryJob } from './delivery-offer-expiry.job'
import { DraftAbandonmentJob } from './draft-abandonment.job'
import { EvidenceRetentionJob } from './evidence-retention.job'
import { JobRunner } from './job-runner'
import { LoginCodeCleanupJob } from './login-code-cleanup.job'
import { PushReceiptsJob } from './push-receipts.job'
import { TransferTimersJob } from './transfer-timers.job'
import { UsageRetentionJob } from './usage-retention.job'
import { UsageRollupJob } from './usage-rollup.job'

/** Scheduled background jobs (P2.4, ADR-028); `JOBS=off` stops them all. */
@Module({
  imports: [ScheduleModule.forRoot(), AiModule, ClaimsModule, RidersModule, PushModule],
  providers: [
    JobRunner,
    AiUserDataReconcileJob,
    EvidenceRetentionJob,
    ClaimInfoTimeoutJob,
    DraftAbandonmentJob,
    BranchReopenJob,
    TransferTimersJob,
    UsageRollupJob,
    UsageRetentionJob,
    DeliveryOfferExpiryJob,
    LoginCodeCleanupJob,
    PushReceiptsJob,
  ],
})
export class JobsModule {}
