import { CanActivate, Injectable, NotFoundException } from '@nestjs/common'

/**
 * `ONLINE_CLAIMS=on` opens the online claim routes; anything else (unset,
 * `off`, a typo) keeps them closed. Off is the default: a flag that fails
 * open would publish a half-reviewed flow.
 */
export const onlineClaimsEnabled = (env: NodeJS.ProcessEnv = process.env) =>
  env.ONLINE_CLAIMS?.trim().toLowerCase() === 'on'

/**
 * Runs before the auth guards, so while the flag is off even an
 * unauthenticated caller gets the same 404 as for a route that doesn't
 * exist (the feature is invisible, not "forbidden").
 */
@Injectable()
export class OnlineClaimsGuard implements CanActivate {
  canActivate(): boolean {
    if (!onlineClaimsEnabled()) throw new NotFoundException()
    return true
  }
}
