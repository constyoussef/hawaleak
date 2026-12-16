import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AcceptInviteDto } from '../business/dto/business.dto';
import { OnlineClaimsGuard } from '../claims/online-claims.guard';
import { AuthService } from './auth.service';
import { Client, type ClientContext } from './client-context';
import { ClaimDto } from './dto/claim.dto';
import { LoginDto } from './dto/login.dto';
import { MfaChallengeDto, MfaLoginDto } from './dto/mfa.dto';
import { OwnerLoginDto } from './dto/owner-login.dto';
import { OwnerSignupDto } from './dto/owner-signup.dto';
import { RefreshDto } from './dto/refresh.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { MFA_CODE_LIMIT } from './mfa/mfa.controller';
import type { JwtPayload } from './jwt-payload';
import { SessionsService } from './sessions.service';

/**
 * Brute-force limits, per client IP. Behind nginx / Render's proxy the IP
 * comes from X-Forwarded-For, which needs `trust proxy` (set in main.ts).
 */
export const LOGIN_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const CLAIM_LIMIT = { default: { limit: 5, ttl: 60_000 } };
/** Sign-up creates accounts: 5 per 10 minutes per client IP. */
const SIGNUP_LIMIT = { default: { limit: 5, ttl: 600_000 } };
/** A client refreshes about every 15 minutes; this only stops abuse. */
const REFRESH_LIMIT = { default: { limit: 30, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionsService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  login(@Body() dto: LoginDto, @Client() client: ClientContext) {
    return this.authService.login(dto, client);
  }

  /** The code step of an admin-app sign-in (P1.6): returns the tokens. */
  @Post('login/mfa')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(MFA_CODE_LIMIT)
  loginMfa(@Body() dto: MfaLoginDto, @Client() client: ClientContext) {
    return this.authService.loginMfa(dto, client);
  }

  /** Required-mode enrolment during sign-in: a new authenticator secret. */
  @Post('login/mfa/setup')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(MFA_CODE_LIMIT)
  loginMfaSetup(@Body() dto: MfaChallengeDto) {
    return this.authService.loginMfaSetup(dto);
  }

  /** Required-mode enrolment: first code turns it on; returns the backup codes. */
  @Post('login/mfa/enable')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(MFA_CODE_LIMIT)
  loginMfaEnable(@Body() dto: MfaLoginDto) {
    return this.authService.loginMfaEnable(dto);
  }

  @Post('owner/login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(LOGIN_LIMIT)
  ownerLogin(@Body() dto: OwnerLoginDto, @Client() client: ClientContext) {
    return this.authService.ownerLogin(dto, client);
  }

  /**
   * Phone + password sign-up for a new owner with no card (P2.8). Behind
   * `ONLINE_CLAIMS` (404 while off, before the throttler). The account is a
   * plain USER: it can only file claims and drafts until an officer approves.
   */
  @Post('owner/signup')
  @HttpCode(200)
  @UseGuards(OnlineClaimsGuard, ThrottlerGuard)
  @Throttle(SIGNUP_LIMIT)
  ownerSignup(@Body() dto: OwnerSignupDto, @Client() client: ClientContext) {
    return this.authService.ownerSignup(dto, client);
  }

  @Post('owner/claim')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(CLAIM_LIMIT)
  claim(@Body() dto: ClaimDto, @Client() client: ClientContext) {
    return this.authService.claim(dto, client);
  }

  /** Join a business with an invite code (P1.4); same limits as a claim. */
  @Post('invite/accept')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(CLAIM_LIMIT)
  acceptInvite(@Body() dto: AcceptInviteDto, @Client() client: ClientContext) {
    return this.authService.acceptInvite(dto, client);
  }

  /** Rotate a refresh token: a new pair in the same session (P1.1). */
  @Post('refresh')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(REFRESH_LIMIT)
  refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  /** Sign out this device: its session stops working at once. */
  @Post('logout')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: { user: JwtPayload }) {
    if (req.user.sid) await this.sessions.revoke(req.user.sid, 'logout');
  }

  /** Sign out everywhere: every session of this account. */
  @Post('logout-all')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logoutAll(@Req() req: { user: JwtPayload }) {
    return { data: { revoked: await this.sessions.revokeAll(req.user.sub, 'logout_all') } };
  }
}
