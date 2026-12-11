import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import type { PlanTargetsReport } from '@hawaleak/types'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { TargetsQueryDto } from './dto/targets.dto'
import { TargetsService } from './targets.service'

/** Plan targets for the Week 13 review. Same permission as the usage numbers: ADMIN, from the admin app. */
@Controller('platform/targets')
export class TargetsController {
  constructor(private readonly targets: TargetsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('usage.view')
  get(@Query() q: TargetsQueryDto): Promise<PlanTargetsReport> {
    return this.targets.report(q.areaId)
  }
}
