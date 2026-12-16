import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { Permission } from '../auth/permission.decorator';
import { PermissionGuard } from '../auth/permission.guard';
import { BusinessesService } from './businesses.service';
import {
  BranchStatusDto,
  BusinessVersionDto,
  CreateInviteDto,
  OptionalReasonDto,
  UpdateBusinessDto,
  UpdateMemberDto,
} from './dto/business.dto';

type Req_ = { user: JwtPayload };

/**
 * Business routes (P1.4), for the app's business accounts. Every :id route
 * 404s unless the caller's active membership allows it (BusinessAccess).
 */
@Controller()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('business.access')
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  /** `business.mine`, not `business.access`: a USER still registering a shop sees their drafts here too. */
  @Get('me/businesses')
  @Permission('business.mine')
  mine(@Req() req: Req_) {
    return this.businesses.mine(req.user.sub);
  }

  @Get('businesses/:id')
  get(@Req() req: Req_, @Param('id') id: string) {
    return this.businesses.get(id, req.user.sub);
  }

  @Patch('businesses/:id')
  update(@Req() req: Req_, @Param('id') id: string, @Body() dto: UpdateBusinessDto) {
    return this.businesses.update(id, req.user.sub, dto);
  }

  @Get('businesses/:id/members')
  members(@Req() req: Req_, @Param('id') id: string) {
    return this.businesses.members(id, req.user.sub);
  }

  @Patch('businesses/:id/members/:membershipId')
  updateMember(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('membershipId') membershipId: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.businesses.updateMember(id, membershipId, req.user.sub, dto);
  }

  @Delete('businesses/:id/members/:membershipId')
  @HttpCode(204)
  removeMember(@Req() req: Req_, @Param('id') id: string, @Param('membershipId') membershipId: string) {
    return this.businesses.removeMember(id, membershipId, req.user.sub);
  }

  @Post('businesses/:id/invites')
  createInvite(@Req() req: Req_, @Param('id') id: string, @Body() dto: CreateInviteDto) {
    return this.businesses.createInvite(id, req.user.sub, dto);
  }

  @Post('businesses/:id/hide')
  @HttpCode(200)
  hide(@Req() req: Req_, @Param('id') id: string, @Body() dto: BusinessVersionDto) {
    return this.businesses.hide(id, req.user.sub, dto);
  }

  @Post('businesses/:id/unhide')
  @HttpCode(200)
  unhide(@Req() req: Req_, @Param('id') id: string, @Body() dto: BusinessVersionDto) {
    return this.businesses.unhide(id, req.user.sub, dto);
  }

  @Post('businesses/:id/archive')
  @HttpCode(200)
  archive(@Req() req: Req_, @Param('id') id: string, @Body() dto: OptionalReasonDto) {
    return this.businesses.archive(id, req.user.sub, dto);
  }

  @Patch('businesses/:id/branches/:placeId/status')
  setBranchStatus(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('placeId') placeId: string,
    @Body() dto: BranchStatusDto,
  ) {
    return this.businesses.setBranchStatus(id, placeId, req.user.sub, dto);
  }
}
