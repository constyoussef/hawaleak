import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles, STAFF_ROLES } from '../auth/roles.decorator'
import { UserRole } from '@prisma/client'
import type { JwtPayload } from '../auth/jwt-payload'
import { ClaimsService } from './claims.service'

@Controller('places')
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  /** Staff: issue a one-time claim code for the owner's card. */
  @Post(':id/claim-code')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...STAFF_ROLES)
  issue(@Param('id') id: string, @Req() req: { user: JwtPayload }) {
    return this.claims.issue(id, req.user.sub)
  }

  /** ADMIN: the members of the place's business (masked phones). */
  @Get(':id/owners')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  owners(@Param('id') id: string) {
    return this.claims.listOwners(id)
  }

  /** ADMIN: remove a member (the Owner's place goes to the oldest Admin); returns the rest. */
  @Delete(':id/owners/:userId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  removeOwner(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Req() req: { user: JwtPayload },
  ) {
    return this.claims.removeOwner(id, userId, req.user.sub)
  }
}
