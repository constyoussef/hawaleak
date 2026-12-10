import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BusinessesService } from './businesses.service';
import { CreateInviteDto, UpdateBusinessDto, UpdateMemberDto } from './dto/business.dto';

type Req_ = { user: JwtPayload };

/**
 * Business routes (P1.4), for the app's business accounts. Every :id route
 * 404s unless the caller's active membership allows it (BusinessAccess).
 */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACE_OWNER)
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  @Get('me/businesses')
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
}
