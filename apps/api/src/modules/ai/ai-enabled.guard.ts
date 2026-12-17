import { CanActivate, Injectable, NotFoundException } from '@nestjs/common'

/**
 * `AI=on` opens the `/ai/*` and `/internal/ai-tools/*` routes; anything else
 * (unset, `off`, a typo) keeps them closed. Off is the default, as for
 * `RIDERS` and `ONLINE_CLAIMS`: a flag that fails open would publish an
 * unfinished feature.
 */
export const aiEnabled = (env: NodeJS.ProcessEnv = process.env) => env.AI?.trim().toLowerCase() === 'on'

/**
 * First guard on every AI route, before authentication: while the flag is
 * off even an unauthenticated caller gets the same 404 as for a route that
 * doesn't exist.
 */
@Injectable()
export class AiEnabledGuard implements CanActivate {
  canActivate(): boolean {
    if (!aiEnabled()) throw new NotFoundException()
    return true
  }
}
