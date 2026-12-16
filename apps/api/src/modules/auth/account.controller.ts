import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AccountService } from './account.service';
import { LOGIN_LIMIT } from './auth.controller';
import { ChangePasswordDto, DeleteAccountDto } from './dto/account.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { JwtPayload } from './jwt-payload';
import { Permission } from './permission.decorator';
import { PermissionGuard } from './permission.guard';

/**
 * The signed-in person's own phone-and-password account (ADR-061). Staff and
 * rider (delivery) tokens never reach it: `account.manage` is held by USER and
 * PLACE_OWNER only. Both routes check the password, so they share the sign-in
 * limit (10 per minute per client IP).
 */
@Controller('account')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('account.manage')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  /** Change the password; every other session ends, this one stays signed in. */
  @Post('password')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  changePassword(@Req() req: { user: JwtPayload }, @Body() dto: ChangePasswordDto) {
    return this.account.changePassword(req.user, dto);
  }

  /** Delete the account for good (Apple 5.1.1(v)); see ADR-061 for what stays. */
  @Post('delete')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  deleteAccount(@Req() req: { user: JwtPayload }, @Body() dto: DeleteAccountDto) {
    return this.account.deleteAccount(req.user, dto);
  }
}
