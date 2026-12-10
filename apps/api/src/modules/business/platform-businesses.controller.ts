import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import {
  BranchStatusDto,
  OptionalReasonDto,
  RequiredReasonDto,
} from './dto/business.dto'
import { PlatformBusinessesService } from './platform-businesses.service'

type Req_ = { user: JwtPayload }

/** Platform moderation of businesses (P2.2); admin app only. */
@Controller('platform/businesses')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PlatformBusinessesController {
  constructor(private readonly businesses: PlatformBusinessesService) {}

  @Get(':id')
  @Permission('owners.manage')
  get(@Param('id') id: string) {
    return this.businesses.get(id)
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @Permission('business.suspend')
  suspend(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: RequiredReasonDto,
  ) {
    return this.businesses.suspend(id, req.user.sub, dto)
  }

  @Post(':id/lift')
  @HttpCode(200)
  @Permission('business.suspend')
  lift(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: OptionalReasonDto,
  ) {
    return this.businesses.lift(id, req.user.sub, dto)
  }

  @Post(':id/hide')
  @HttpCode(200)
  @Permission('business.suspend')
  hide(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: RequiredReasonDto,
  ) {
    return this.businesses.hide(id, req.user.sub, dto)
  }

  @Post(':id/unhide')
  @HttpCode(200)
  @Permission('business.suspend')
  unhide(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: OptionalReasonDto,
  ) {
    return this.businesses.unhide(id, req.user.sub, dto)
  }

  @Post(':id/archive')
  @HttpCode(200)
  @Permission('business.archive')
  archive(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: RequiredReasonDto,
  ) {
    return this.businesses.archive(id, req.user.sub, dto)
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Permission('business.archive')
  restore(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: OptionalReasonDto,
  ) {
    return this.businesses.restore(id, req.user.sub, dto)
  }

  @Patch(':id/branches/:placeId/status')
  @Permission('business.suspend')
  setBranchStatus(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('placeId') placeId: string,
    @Body() dto: BranchStatusDto,
  ) {
    return this.businesses.setBranchStatus(id, placeId, req.user.sub, dto)
  }
}
