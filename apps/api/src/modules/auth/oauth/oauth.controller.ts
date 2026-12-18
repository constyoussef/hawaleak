import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Client, type ClientContext } from '../client-context';
import { AppleSignInDto, GoogleSignInDto } from './oauth-auth.dto';
import { OAuthAuthService } from './oauth-auth.service';
import { AuthAppleEnabledGuard, AuthGoogleEnabledGuard } from './oauth-flags';

/** Per client IP. */
const LIMIT = { default: { limit: 20, ttl: 60_000 } };

/**
 * Google and Apple sign-in (ADR-075, A3 and A4). Each route sits behind its
 * own flag, checked first: while off, a plain 404.
 */
@Controller('auth')
export class OAuthController {
  constructor(private readonly oauth: OAuthAuthService) {}

  @Post('google')
  @HttpCode(200)
  @UseGuards(AuthGoogleEnabledGuard, ThrottlerGuard)
  @Throttle(LIMIT)
  google(@Body() dto: GoogleSignInDto, @Client() client: ClientContext) {
    return this.oauth.signInGoogle(dto.idToken, client);
  }

  @Post('apple')
  @HttpCode(200)
  @UseGuards(AuthAppleEnabledGuard, ThrottlerGuard)
  @Throttle(LIMIT)
  apple(@Body() dto: AppleSignInDto, @Client() client: ClientContext) {
    return this.oauth.signInApple(dto.identityToken, dto.nonce, dto.fullName, dto.authorizationCode, client);
  }
}
