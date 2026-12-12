import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { AdminRiderCreateDto, AdminRiderListQueryDto, AdminRiderSuspendDto } from './dto/admin-riders.dto'
import { AdminRidersService } from './admin-riders.service'
import { RidersEnabledGuard } from './riders-enabled.guard'

type Req_ = { user: JwtPayload }

/**
 * Admin management of riders (P7.0.4). `/platform/*` like the other admin
 * routes; ADMIN with an admin-app token (`riders.manage`), and behind the
 * `RIDERS` flag (404 while off, before authentication).
 */
@Controller('platform/riders')
@UseGuards(RidersEnabledGuard, JwtAuthGuard, PermissionGuard)
@Permission('riders.manage')
export class AdminRidersController {
  constructor(private readonly riders: AdminRidersService) {}

  @Get()
  list(@Query() q: AdminRiderListQueryDto) {
    return this.riders.list(q)
  }

  /** The body carries the one-time password: never cached. */
  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Req() req: Req_, @Body() dto: AdminRiderCreateDto) {
    return this.riders.create(dto, req.user.sub)
  }

  @Post(':id/activate')
  @HttpCode(200)
  activate(@Req() req: Req_, @Param('id') id: string) {
    return this.riders.activate(id, req.user.sub)
  }

  @Post(':id/suspend')
  @HttpCode(200)
  suspend(@Req() req: Req_, @Param('id') id: string, @Body() dto: AdminRiderSuspendDto) {
    return this.riders.suspend(id, req.user.sub, dto.reason)
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  resetPassword(@Req() req: Req_, @Param('id') id: string) {
    return this.riders.resetPassword(id, req.user.sub)
  }
}
