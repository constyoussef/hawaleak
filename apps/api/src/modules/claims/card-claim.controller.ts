import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { IsString, MaxLength } from 'class-validator'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { CardClaimService } from './card-claim.service'

/** Guessing a code is the only attack here: the same 5 a minute per IP as the public claim route. */
const CARD_CLAIM_LIMIT = { default: { limit: 5, ttl: 60_000 } }

export class ClaimCardDto {
  @IsString()
  @MaxLength(32)
  code!: string
}

/**
 * `POST /me/claim-card`: a signed-in USER or PLACE_OWNER redeems a printed
 * claim card. Deliberately NOT behind `ONLINE_CLAIMS`: the card path works
 * while online claims are off.
 */
@Controller('me/claim-card')
@UseGuards(JwtAuthGuard, PermissionGuard, ThrottlerGuard)
@Permission('claims.submit')
export class CardClaimController {
  constructor(private readonly cards: CardClaimService) {}

  @Post()
  @HttpCode(200)
  @Throttle(CARD_CLAIM_LIMIT)
  claim(@Req() req: { user: JwtPayload }, @Body() dto: ClaimCardDto) {
    return this.cards.claim(req.user.sub, dto.code)
  }
}
