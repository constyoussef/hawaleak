import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import {
  ApproveClaimDto,
  MoreInfoDto,
  PhoneCheckDto,
  RejectClaimDto,
  ReviewListQueryDto,
} from './platform-claims.dto'
import { PlatformClaimsService } from './platform-claims.service'

type Req_ = { user: JwtPayload }

/**
 * Platform review of claims and owner drafts (P2.4, P2.7); admin app only.
 * Not behind ONLINE_CLAIMS: card claims show in the history too, and the
 * officer must see the queue whatever the flag says.
 */
@Controller('platform/claims')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PlatformClaimsController {
  constructor(private readonly claims: PlatformClaimsService) {}

  @Get()
  @Permission('claims.review')
  list(@Query() q: ReviewListQueryDto) {
    return this.claims.list(q)
  }

  /** Before `:id`, or "counts" would be read as a claim id. */
  @Get('counts')
  @Permission('claims.review')
  counts() {
    return this.claims.counts()
  }

  @Get(':id')
  @Permission('claims.review')
  get(@Param('id') id: string) {
    return this.claims.get(id)
  }

  /** A 5-minute signed URL for the claim's photo; every call is audited. */
  @Get(':id/evidence')
  @Permission('claims.review')
  evidence(@Req() req: Req_, @Param('id') id: string) {
    return this.claims.evidence(id, req.user.sub)
  }

  @Post(':id/start-review')
  @HttpCode(200)
  @Permission('claims.review')
  startReview(@Req() req: Req_, @Param('id') id: string) {
    return this.claims.startReview(id, req.user.sub)
  }

  @Post(':id/more-info')
  @HttpCode(200)
  @Permission('claims.review')
  moreInfo(@Req() req: Req_, @Param('id') id: string, @Body() dto: MoreInfoDto) {
    return this.claims.moreInfo(id, req.user.sub, dto)
  }

  @Post(':id/phone-check')
  @HttpCode(200)
  @Permission('claims.review')
  phoneCheck(@Req() req: Req_, @Param('id') id: string, @Body() dto: PhoneCheckDto) {
    return this.claims.phoneCheck(id, req.user.sub, dto)
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Permission('claims.review')
  approve(@Req() req: Req_, @Param('id') id: string, @Body() dto: ApproveClaimDto) {
    return this.claims.approve(id, req.user.sub, dto)
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Permission('claims.review')
  reject(@Req() req: Req_, @Param('id') id: string, @Body() dto: RejectClaimDto) {
    return this.claims.reject(id, req.user.sub, dto)
  }
}
