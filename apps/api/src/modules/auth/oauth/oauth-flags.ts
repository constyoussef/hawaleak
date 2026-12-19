import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';

const on = (v: string | undefined) => v?.trim().toLowerCase() === 'on';

/** `AUTH_GOOGLE=on` opens `POST /auth/google` (ADR-075); anything else keeps it closed. */
export const authGoogleEnabled = (env: NodeJS.ProcessEnv = process.env) => on(env.AUTH_GOOGLE);
/** `AUTH_APPLE=on` opens `POST /auth/apple` (ADR-075); anything else keeps it closed. */
export const authAppleEnabled = (env: NodeJS.ProcessEnv = process.env) => on(env.AUTH_APPLE);

/** First guard on the route, before the throttler: off answers a plain 404. */
@Injectable()
export class AuthGoogleEnabledGuard implements CanActivate {
  canActivate(): boolean {
    if (!authGoogleEnabled()) throw new NotFoundException();
    return true;
  }
}

@Injectable()
export class AuthAppleEnabledGuard implements CanActivate {
  canActivate(): boolean {
    if (!authAppleEnabled()) throw new NotFoundException();
    return true;
  }
}

/** A comma-separated env value as a clean list. */
export const csv = (raw: string | undefined): string[] =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
