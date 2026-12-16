import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayload } from './jwt-payload';
import { SessionsService } from './sessions.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly sessions: SessionsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  /**
   * Tokens with a session id (P1.1) work only while the session is open,
   * and carry the account's *current* role, so a demoted or removed
   * account stops at its next call. Older tokens (no `sid`) are accepted
   * as before until they expire.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload> {
    if (!payload.sid) {
      // Pre-P1.1 tokens have no session to revoke; a deleted account still ends them.
      if (!(await this.sessions.accountActive(payload.sub))) throw new UnauthorizedException('Session ended');
      return payload;
    }
    const live = await this.sessions.check(payload.sid);
    if (!live) throw new UnauthorizedException('Session ended');
    return { ...payload, role: live.role };
  }
}
