import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { AnswerClaimDto, EvidenceUploadDto, SubmitClaimDto } from './claimant-claims.dto'
import { ClaimantClaimsService } from './claimant-claims.service'
import { OnlineClaimsGuard } from './online-claims.guard'

/**
 * Online claims for the signed-in claimant (P2.5). The flag guard is first,
 * so while `ONLINE_CLAIMS` is off every caller gets 404, signed in or not.
 */
@Controller('claims')
@UseGuards(OnlineClaimsGuard, JwtAuthGuard, PermissionGuard)
@Permission('claims.submit')
export class ClaimantClaimsController {
  constructor(private readonly claims: ClaimantClaimsService) {}

  /** A presigned PUT for the claim photo. */
  @Post('evidence')
  @HttpCode(200)
  presign(@Req() req: { user: JwtPayload }, @Body() dto: EvidenceUploadDto) {
    return this.claims.presign(req.user.sub, dto.sizeBytes)
  }

  @Post()
  submit(@Req() req: { user: JwtPayload }, @Body() dto: SubmitClaimDto) {
    return this.claims.submit(req.user.sub, dto)
  }

  @Get('mine')
  mine(@Req() req: { user: JwtPayload }) {
    return this.claims.mine(req.user.sub)
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@Req() req: { user: JwtPayload }, @Param('id') id: string) {
    return this.claims.withdraw(req.user.sub, id)
  }

  @Post(':id/answer')
  @HttpCode(200)
  answer(@Req() req: { user: JwtPayload }, @Param('id') id: string, @Body() dto: AnswerClaimDto) {
    return this.claims.answer(req.user.sub, id, dto)
  }
}
