import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { RiderReleaseDto } from './dto/delivery-requests.dto'
import { CurrentRider, RiderGuard, type RiderContext } from './rider.guard'
import { RidersEnabledGuard } from './riders-enabled.guard'

/** Accept and decline are rate limited per client (section 11, rule 8). */
const OFFER_LIMIT = { default: { limit: 30, ttl: 60_000 } }

/**
 * A rider's offers and the give-back of a run (delivery-plan 10.2, ADR-056).
 * Same guards as the other rider routes: `RIDERS` flag, JWT, `RiderGuard`
 * (an ACTIVE profile, the password-change gate).
 */
@Controller('rider')
@UseGuards(RidersEnabledGuard, JwtAuthGuard, RiderGuard)
export class RiderOffersController {
  constructor(private readonly dispatch: DeliveryDispatchService) {}

  @Get('offers')
  list(@CurrentRider() rider: RiderContext) {
    return this.dispatch.listOffers(rider)
  }

  @Post('offers/:id/accept')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(OFFER_LIMIT)
  accept(@CurrentRider() rider: RiderContext, @Param('id') id: string) {
    return this.dispatch.accept(rider, id)
  }

  @Post('offers/:id/decline')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(OFFER_LIMIT)
  decline(@CurrentRider() rider: RiderContext, @Param('id') id: string) {
    return this.dispatch.decline(rider, id)
  }

  @Post('tasks/:id/release')
  @HttpCode(200)
  release(@CurrentRider() rider: RiderContext, @Param('id') id: string, @Body() dto: RiderReleaseDto) {
    return this.dispatch.release(rider, id, dto)
  }
}
