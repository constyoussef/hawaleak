import { Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, STAFF_ROLES } from '../auth/roles.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { ClaimsService } from './claims.service';

@Controller('places')
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  /** Staff: issue a one-time claim code for the owner's card. */
  @Post(':id/claim-code')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...STAFF_ROLES)
  issue(@Param('id') id: string, @Req() req: { user: JwtPayload }) {
    return this.claims.issue(id, req.user.sub);
  }
}
