import { CanActivate, Injectable, NotFoundException } from '@nestjs/common'

/**
 * `RIDERS=on` opens the `/rider/*` routes (P7.0); anything else (unset,
 * `off`, a typo) keeps them closed. Off is the default, as for
 * `ONLINE_CLAIMS`: a flag that fails open would publish an unfinished flow.
 */
export const ridersEnabled = (env: NodeJS.ProcessEnv = process.env) =>
  env.RIDERS?.trim().toLowerCase() === 'on'

/**
 * First guard on every rider route, before authentication and the
 * throttler: while the flag is off even an unauthenticated caller gets the
 * same 404 as for a route that doesn't exist.
 */
@Injectable()
export class RidersEnabledGuard implements CanActivate {
  canActivate(): boolean {
    if (!ridersEnabled()) throw new NotFoundException()
    return true
  }
}
