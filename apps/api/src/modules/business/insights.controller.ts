import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common'
import type { BusinessInsightDays } from '@hawaleak/types'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { InsightsQueryDto } from './dto/insights.dto'
import { InsightsService } from './insights.service'

/**
 * The shop front's numbers (business plan 4.2). Any role with
 * `business.view` reads them, limited to its own branches; a refusal is a
 * 404 like every other business route.
 */
@Controller('businesses/:businessId/insights')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('business.access')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  get(@Req() req: { user: JwtPayload }, @Param('businessId') businessId: string, @Query() q: InsightsQueryDto) {
    return this.insights.insights(req.user.sub, businessId, (q.days ?? 7) as BusinessInsightDays)
  }
}
