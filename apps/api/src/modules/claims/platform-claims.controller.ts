import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { PlatformClaimsService } from './platform-claims.service'

/** Platform review of claims (P2.4 onward); admin app only. */
@Controller('platform/claims')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PlatformClaimsController {
  constructor(private readonly claims: PlatformClaimsService) {}

  /** A 5-minute signed URL for the claim's photo; every call is audited. */
  @Get(':id/evidence')
  @Permission('claims.review')
  evidence(@Req() req: { user: JwtPayload }, @Param('id') id: string) {
    return this.claims.evidence(id, req.user.sub)
  }
}
