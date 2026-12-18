import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';

/**
 * `AUTH_EMAIL=on` opens `/auth/email/*` (ADR-075); anything else (unset,
 * `off`, a typo) keeps it closed. Off is the default, as for `RIDERS`.
 */
export const authEmailEnabled = (env: NodeJS.ProcessEnv = process.env) =>
  env.AUTH_EMAIL?.trim().toLowerCase() === 'on';

/** First guard on both routes, before the throttler: off answers a plain 404. */
@Injectable()
export class AuthEmailEnabledGuard implements CanActivate {
  canActivate(): boolean {
    if (!authEmailEnabled()) throw new NotFoundException();
    return true;
  }
}
