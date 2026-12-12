import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import {
  AdminTaskAssignDto,
  AdminTaskCancelDto,
  AdminTaskCreateDto,
  AdminTaskListQueryDto,
  AdminTaskReturnedDto,
} from './dto/admin-delivery.dto'
import { AdminDeliveryService } from './admin-delivery.service'
import { RidersEnabledGuard } from './riders-enabled.guard'

type Req_ = { user: JwtPayload }

/**
 * Admin management of delivery tasks (P7.0.4): ADMIN with an admin-app
 * token (`delivery.manage`), behind the `RIDERS` flag (404 while off).
 */
@Controller('platform/delivery/tasks')
@UseGuards(RidersEnabledGuard, JwtAuthGuard, PermissionGuard)
@Permission('delivery.manage')
export class AdminDeliveryController {
  constructor(private readonly tasks: AdminDeliveryService) {}

  @Get()
  list(@Query() q: AdminTaskListQueryDto) {
    return this.tasks.list(q)
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.tasks.get(id)
  }

  @Post()
  create(@Req() req: Req_, @Body() dto: AdminTaskCreateDto) {
    return this.tasks.create(dto, req.user.sub)
  }

  @Post(':id/assign')
  @HttpCode(200)
  assign(@Req() req: Req_, @Param('id') id: string, @Body() dto: AdminTaskAssignDto) {
    return this.tasks.assign(id, dto.riderId, req.user.sub)
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Req() req: Req_, @Param('id') id: string, @Body() dto: AdminTaskCancelDto) {
    return this.tasks.cancel(id, dto, req.user.sub)
  }

  @Post(':id/returned')
  @HttpCode(200)
  returned(@Req() req: Req_, @Param('id') id: string, @Body() dto: AdminTaskReturnedDto) {
    return this.tasks.returned(id, dto, req.user.sub)
  }
}
