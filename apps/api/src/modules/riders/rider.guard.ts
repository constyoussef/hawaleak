import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { RiderStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { isDeliveryAudience } from '../auth/permissions'
import type { JwtPayload } from '../auth/jwt-payload'

/** Machine-readable code of the 403 while a rider must change their password. */
export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED'

const ALLOW_PASSWORD_CHANGE_KEY = 'rider_allow_must_change_password'

/**
 * Marks a rider route that works while `mustChangePassword` is set (only
 * the password change itself). Every other rider route is refused with a
 * 403 `PASSWORD_CHANGE_REQUIRED` until the password is changed.
 */
export const AllowMustChangePassword = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_KEY, true)

/** What the guard knows about the rider behind the request. */
export interface RiderContext {
  /** `RiderProfile.id` */
  id: string
  userId: string
  displayName: string
  mustChangePassword: boolean
}

/** The rider the guard resolved (`@CurrentRider()`); only on routes with `RiderGuard`. */
export const CurrentRider = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RiderContext => {
    return ctx.switchToHttp().getRequest<{ rider: RiderContext }>().rider
  },
)

/**
 * Guard for every `/rider/*` route (P7.0.2, identity-access §6). Must run
 * after JwtAuthGuard (and the `RIDERS` flag guard).
 *
 * - The token must be for the delivery app (`aud: delivery`) and carry a
 *   session; any other audience gets 401, since the token, not the account,
 *   is wrong.
 * - The account must hold an ACTIVE `RiderProfile`, checked on every call.
 *   Suspended or removed mid-session gets 401 on the next request, even
 *   though a token may still be alive. The answer is the same as for a bad
 *   token so a probe learns nothing about rider accounts.
 * - While `mustChangePassword` is set, only routes marked
 *   `@AllowMustChangePassword()` work; the rest get 403
 *   `PASSWORD_CHANGE_REQUIRED`. Future rider routes get this for free.
 */
@Injectable()
export class RiderGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<{ user?: JwtPayload; rider?: RiderContext }>()
    const user = req.user
    if (!user || !user.sid || !isDeliveryAudience(user.aud)) {
      throw new UnauthorizedException('Sign in to the delivery app for this')
    }
    const profile = await this.prisma.riderProfile.findUnique({
      where: { userId: user.sub },
      select: {
        id: true,
        userId: true,
        displayName: true,
        status: true,
        mustChangePassword: true,
        deletedAt: true,
      },
    })
    if (!profile || profile.deletedAt || profile.status !== RiderStatus.ACTIVE)
      throw new UnauthorizedException('Session ended')
    const allowed = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOW_PASSWORD_CHANGE_KEY,
      [context.getHandler(), context.getClass()],
    )
    if (profile.mustChangePassword && !allowed) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: PASSWORD_CHANGE_REQUIRED,
        message: 'Change your password before continuing',
      })
    }
    req.rider = {
      id: profile.id,
      userId: profile.userId,
      displayName: profile.displayName,
      mustChangePassword: profile.mustChangePassword,
    }
    return true
  }
}
