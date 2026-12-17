import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { AccountService } from '../auth/account.service'
import { Client, type ClientContext } from '../auth/client-context'
import { DeleteAccountDto } from '../auth/dto/account.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { RiderLoginDto, RiderPasswordDto } from './dto/rider-auth.dto'
import { AllowMustChangePassword, CurrentRider, RiderGuard, type RiderContext } from './rider.guard'
import { RidersEnabledGuard } from './riders-enabled.guard'
import { RidersService } from './riders.service'

/** Same limit as owner login: per client IP. */
const LOGIN_LIMIT = { default: { limit: 10, ttl: 60_000 } }

/**
 * Rider sign-in (P7.0.2). Behind the `RIDERS` flag: while it is off every
 * route here answers 404, before authentication and the throttler.
 */
@Controller('rider/auth')
export class RidersAuthController {
  constructor(
    private readonly riders: RidersService,
    private readonly account: AccountService,
  ) {}

  /** Phone + password; only an ACTIVE rider gets a (`aud: delivery`) session. */
  @Post('login')
  @HttpCode(200)
  @UseGuards(RidersEnabledGuard, ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  login(@Body() dto: RiderLoginDto, @Client() client: ClientContext) {
    return this.riders.login(dto, client)
  }

  /** Change the password; the only rider route that works while it must be changed. */
  @Post('password')
  @HttpCode(200)
  @AllowMustChangePassword()
  @UseGuards(RidersEnabledGuard, JwtAuthGuard, RiderGuard, ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  changePassword(@Body() dto: RiderPasswordDto, @CurrentRider() rider: RiderContext, @Req() req: { user: JwtPayload }) {
    return this.riders.changePassword(rider, dto, req.user.sid!)
  }

  /** Permanently delete the rider's own account (ADR-063, Apple 5.1.1(v)). */
  @Post('delete')
  @HttpCode(200)
  @AllowMustChangePassword()
  @UseGuards(RidersEnabledGuard, JwtAuthGuard, RiderGuard, ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  deleteAccount(@Body() dto: DeleteAccountDto, @Req() req: { user: JwtPayload }) {
    return this.account.deleteAccount(req.user, dto)
  }
}
