import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ClaimDto } from './dto/claim.dto';
import { LoginDto } from './dto/login.dto';
import { OwnerLoginDto } from './dto/owner-login.dto';

/**
 * Brute-force limits, per client IP. Behind nginx / Render's proxy the IP
 * comes from X-Forwarded-For, which needs `trust proxy` (set in main.ts).
 */
const LOGIN_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const CLAIM_LIMIT = { default: { limit: 5, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('owner/login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  ownerLogin(@Body() dto: OwnerLoginDto) {
    return this.authService.ownerLogin(dto);
  }

  @Post('owner/claim')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(CLAIM_LIMIT)
  claim(@Body() dto: ClaimDto) {
    return this.authService.claim(dto);
  }
}
