import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { PERMISSION_KEY } from './permission.decorator'
import { ADMIN_AUDIENCE_ONLY, isAdminAudience, roleHas, type PlatformPermission } from './permissions'
import type { JwtPayload } from './jwt-payload'

/**
 * Must run after JwtAuthGuard, which puts the token payload on
 * request.user. A route with this guard but no `@Permission` is refused:
 * the guard fails closed.
 *
 * A role that lacks the permission gets 403. A role that holds it but
 * presents a token for the wrong app gets 401 (RFC 6750 `invalid_token`):
 * the token, not the account, is wrong, and the admin web answers a 401 by
 * sending the user to sign in again, which issues an admin-app token.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permission = this.reflector.getAllAndOverride<PlatformPermission | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!permission) return false
    const user = context.switchToHttp().getRequest().user as JwtPayload | undefined
    if (!user || !roleHas(user.role, permission)) return false
    if (ADMIN_AUDIENCE_ONLY.has(permission) && !isAdminAudience(user.aud)) {
      throw new UnauthorizedException('Sign in to the admin app for this')
    }
    return true
  }
}
