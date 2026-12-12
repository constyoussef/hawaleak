import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RiderAvailabilityDto, RiderHistoryQueryDto, RiderTaskEventDto } from './dto/rider-tasks.dto'
import { AllowMustChangePassword, CurrentRider, RiderGuard, type RiderContext } from './rider.guard'
import { RidersEnabledGuard } from './riders-enabled.guard'
import { RiderTasksService } from './rider-tasks.service'

/** An offline queue may flush a burst of events: 30/min per client IP. */
const EVENTS_LIMIT = { default: { limit: 30, ttl: 60_000 } }

/**
 * Rider profile, tasks and status events (P7.0.3). Behind the `RIDERS`
 * flag (404 while off), then JWT, then `RiderGuard` (`aud: delivery`, an
 * ACTIVE profile, and the password-change gate except where marked).
 */
@Controller('rider')
@UseGuards(RidersEnabledGuard, JwtAuthGuard, RiderGuard)
export class RiderTasksController {
  constructor(private readonly tasks: RiderTasksService) {}

  /** Works while the password must be changed, so the app can show that screen. */
  @Get('me')
  @AllowMustChangePassword()
  me(@CurrentRider() rider: RiderContext) {
    return this.tasks.me(rider)
  }

  @Put('me/availability')
  setAvailability(@CurrentRider() rider: RiderContext, @Body() dto: RiderAvailabilityDto) {
    return this.tasks.setAvailability(rider, dto)
  }

  @Get('tasks/active')
  active(@CurrentRider() rider: RiderContext) {
    return this.tasks.active(rider)
  }

  @Get('tasks/:id')
  get(@CurrentRider() rider: RiderContext, @Param('id') id: string) {
    return this.tasks.get(rider, id)
  }

  @Get('history')
  history(@CurrentRider() rider: RiderContext, @Query() q: RiderHistoryQueryDto) {
    return this.tasks.history(rider, q)
  }

  @Post('tasks/:id/events')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(EVENTS_LIMIT)
  event(@CurrentRider() rider: RiderContext, @Param('id') id: string, @Body() dto: RiderTaskEventDto) {
    return this.tasks.event(rider, id, dto)
  }
}
