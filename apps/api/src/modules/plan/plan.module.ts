import { Module } from '@nestjs/common'
import { TargetsModule } from '../targets/targets.module'
import { PlanController } from './plan.controller'
import { PlanService } from './plan.service'

/** The editable plan checklist (ADMIN, from the admin app). Live figures come from TargetsService. */
@Module({
  imports: [TargetsModule],
  controllers: [PlanController],
  providers: [PlanService],
})
export class PlanModule {}
