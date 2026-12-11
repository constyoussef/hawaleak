import { Module } from '@nestjs/common'
import { AreaModule } from '../area/area.module'
import { UsageController } from './usage.controller'
import { UsageSummaryService } from './usage-summary.service'
import { UsageService } from './usage.service'

/** Usage analytics (ADR-018, ADR-049). Its two jobs live in `modules/jobs/`. */
@Module({
  imports: [AreaModule],
  controllers: [UsageController],
  providers: [UsageService, UsageSummaryService],
})
export class UsageModule {}
