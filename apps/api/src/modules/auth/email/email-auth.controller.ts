import { Body, Controller, Headers, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Client, type ClientContext } from '../client-context';
import { AuthEmailEnabledGuard } from './auth-email-enabled.guard';
import { EmailStartDto, EmailVerifyDto } from './email-auth.dto';
import { EmailAuthService } from './email-auth.service';

/** Per client IP; the per-email and per-code limits live in the service. */
const START_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const VERIFY_LIMIT = { default: { limit: 20, ttl: 60_000 } };

/** A client-chosen device id; anything odd is dropped rather than rejected. */
export const cleanDeviceId = (raw: string | string[] | undefined): string | null => {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v && /^[\w.:-]{8,100}$/.test(v) ? v : null;
};

/**
 * Email-code sign-in (ADR-075, A2). Behind `AUTH_EMAIL`: the flag guard is
 * first, so while it is off both routes answer a plain 404.
 */
@Controller('auth/email')
@UseGuards(AuthEmailEnabledGuard, ThrottlerGuard)
export class EmailAuthController {
  constructor(private readonly email: EmailAuthService) {}

  @Post('start')
  @HttpCode(202)
  @Throttle(START_LIMIT)
  start(@Body() dto: EmailStartDto, @Req() req: { ip?: string }, @Headers('x-device-id') device?: string) {
    return this.email.start(dto.email, dto.locale, { ip: req.ip ?? null, deviceId: cleanDeviceId(device) });
  }

  @Post('verify')
  @HttpCode(200)
  @Throttle(VERIFY_LIMIT)
  verify(@Body() dto: EmailVerifyDto, @Client() client: ClientContext) {
    return this.email.verify(dto.email, dto.code, client);
  }
}
