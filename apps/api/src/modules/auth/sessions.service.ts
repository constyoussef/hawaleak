import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RiderStatus, UserRole } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma.service';
import type { ClientContext } from './client-context';
import type { JwtPayload } from './jwt-payload';
import { STAFF_ROLES } from './permissions';

/** How a session was opened; re-checked on every request and refresh. */
export type SessionKind = 'staff' | 'owner' | 'rider';

export type SessionUser = { id: string; role: UserRole; email: string | null; phone: string | null };

export type IssuedTokens = {
  accessToken: string;
  /** Only for clients that support refresh (`X-Client-Supports: refresh`). */
  refreshToken?: string;
  accessTokenExpiresAt?: string;
};

/** The session fields its tokens are signed from. */
type SessionRef = { id: string; kind: string; audience: string; mfa: boolean };

/** A refresh token presented again within this window is a client race, not theft. */
export const REUSE_GRACE_MS = 10_000;
/** `lastUsedAt` is written at most this often per session. */
const TOUCH_EVERY_MS = 60_000;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** True when the account may still use a session of this kind. */
export function kindAllows(kind: string, role: UserRole): boolean {
  if (kind === 'staff') return STAFF_ROLES.includes(role);
  // A USER signed up in the app (P2.8) until an approval makes them an owner.
  if (kind === 'owner') return role === UserRole.PLACE_OWNER || role === UserRole.USER;
  // A rider is a vetted non-staff account; being ACTIVE is checked on every
  // call and refresh (RiderGuard, refresh) because it is not a role.
  if (kind === 'rider') return !STAFF_ROLES.includes(role);
  return false;
}

/** '15m' / '7d' / '30s' / '2h' → milliseconds (the formats JWT_EXPIRES_IN uses). */
export function durationMs(value: string): number {
  const m = /^(\d+)\s*([smhd])$/.exec(value.trim());
  if (!m) throw new Error(`Bad duration: ${value}`);
  const unit = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as 's' | 'm' | 'h' | 'd'];
  return Number(m[1]) * unit;
}

/**
 * Sessions (P1.1, ADR-045). Every sign-in opens a revocable session.
 * Clients that support refresh get a short access token plus a rotating
 * refresh token; the rest keep today's long access token, so installed
 * apps work unchanged. Tokens carry `sid`; the JWT strategy checks the
 * session (and reads the current role) on every request.
 */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private get refreshEnabled() {
    return this.config.get<string>('REFRESH_TOKENS', 'on') !== 'off';
  }
  private get shortTtl() {
    return this.config.get<string>('ACCESS_TOKEN_TTL', '15m');
  }
  private get longTtl() {
    return this.config.get<string>('JWT_EXPIRES_IN', '7d');
  }
  private get refreshTtlMs() {
    return Number(this.config.get<string>('REFRESH_TOKEN_DAYS', '30')) * 86_400_000;
  }

  private claimsFor(user: SessionUser, kind: string): Pick<JwtPayload, 'email' | 'phone'> {
    return kind === 'staff' ? { email: user.email } : { phone: user.phone };
  }

  private async sign(user: SessionUser, s: SessionRef, ttl: string) {
    const payload: JwtPayload = { sub: user.id, role: user.role, ...this.claimsFor(user, s.kind), sid: s.id };
    if (s.mfa) payload.amr = ['pwd', 'otp'];
    // `expiresIn` accepts the ms-style strings JWT_EXPIRES_IN already uses.
    return this.jwt.signAsync(payload, { expiresIn: ttl as never, audience: s.audience });
  }

  private async newRefreshToken(sessionId: string, now: Date) {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: { sessionId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + this.refreshTtlMs) },
    });
    return token;
  }

  private async tokens(user: SessionUser, s: SessionRef, refresh: boolean, now: Date) {
    if (!refresh) {
      return { accessToken: await this.sign(user, s, this.longTtl) } satisfies IssuedTokens;
    }
    const accessToken = await this.sign(user, s, this.shortTtl);
    return {
      accessToken,
      refreshToken: await this.newRefreshToken(s.id, now),
      accessTokenExpiresAt: new Date(now.getTime() + durationMs(this.shortTtl)).toISOString(),
    } satisfies IssuedTokens;
  }

  /**
   * Open a session at sign-in and issue its tokens. `mfa`: the second
   * factor was checked for this sign-in (P1.6); the session's tokens say so.
   */
  async start(
    user: SessionUser,
    kind: SessionKind,
    client: ClientContext,
    now = new Date(),
    opts: { mfa?: boolean } = {},
  ): Promise<IssuedTokens> {
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        audience: client.audience,
        kind,
        userAgent: client.userAgent?.slice(0, 300) ?? null,
        mfaAt: opts.mfa ? now : null,
      },
      select: { id: true },
    });
    const ref = { id: session.id, kind, audience: client.audience, mfa: !!opts.mfa };
    return this.tokens(user, ref, client.refresh && this.refreshEnabled, now);
  }

  /**
   * Rotate a refresh token: the old one is spent, a new pair is issued in
   * the same session. A spent token presented again after the grace
   * period revokes the session (likely theft).
   */
  async refresh(token: string, now = new Date()): Promise<IssuedTokens & { user: SessionUser }> {
    const denied = () => new UnauthorizedException('Session expired');
    if (!this.refreshEnabled) throw denied();
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        session: { include: { user: { select: { id: true, role: true, email: true, phone: true } } } },
      },
    });
    if (!row || row.session.revokedAt || row.expiresAt <= now) throw denied();
    const { session } = row;

    if (row.usedAt) {
      if (now.getTime() - row.usedAt.getTime() > REUSE_GRACE_MS) {
        await this.revoke(session.id, 'refresh_reuse', now);
        this.logger.warn(`Refresh token reused; session ${session.id} revoked`);
        throw denied();
      }
    } else {
      // Single use under concurrency: only one caller marks it spent.
      await this.prisma.refreshToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
    }

    if (!kindAllows(session.kind, session.user.role)) {
      await this.revoke(session.id, 'role_changed', now);
      throw denied();
    }
    if (session.kind === 'rider') {
      // A suspended rider keeps no refresh path (suspension also revokes sessions).
      const profile = await this.prisma.riderProfile.findUnique({
        where: { userId: session.userId },
        select: { status: true },
      });
      if (profile?.status !== RiderStatus.ACTIVE) {
        await this.revoke(session.id, 'rider_inactive', now);
        throw denied();
      }
    }
    await this.prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: now } });
    const ref = { id: session.id, kind: session.kind, audience: session.audience, mfa: !!session.mfaAt };
    const issued = await this.tokens(session.user, ref, true, now);
    return { ...issued, user: session.user };
  }

  /**
   * Checked on every authenticated request for tokens that carry `sid`.
   * Returns the account's current role, or null when the session is
   * revoked, gone, or no longer allowed for that role.
   */
  async check(sessionId: string, now = new Date()): Promise<{ role: UserRole } | null> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, kind: true, lastUsedAt: true, user: { select: { role: true } } },
    });
    if (!session || session.revokedAt || !kindAllows(session.kind, session.user.role)) return null;
    if (now.getTime() - session.lastUsedAt.getTime() > TOUCH_EVERY_MS) {
      // Best effort; a failed touch must not fail the request.
      await this.prisma.session
        .update({ where: { id: sessionId }, data: { lastUsedAt: now } })
        .catch(() => undefined);
    }
    return { role: session.user.role };
  }

  /** False once the account was deleted (ADR-062); for tokens that carry no `sid`. */
  async accountActive(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { deletedAt: true } });
    return !!user && !user.deletedAt;
  }

  async revoke(sessionId: string, reason: string, now = new Date()) {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: now, revokeReason: reason },
    });
    // The device signed out: it must stop getting pushes (ADR-029).
    await this.prisma.pushToken.deleteMany({ where: { sessionId } });
  }

  /** Revoke every open session of a user; returns how many were open. */
  async revokeAll(userId: string, reason: string, now = new Date()) {
    const res = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now, revokeReason: reason },
    });
    await this.prisma.pushToken.deleteMany({ where: { userId } });
    return res.count;
  }

  /** Revoke every open session of a user except one (e.g. after a password change). */
  async revokeOthers(userId: string, keepSessionId: string, reason: string, now = new Date()) {
    const res = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, id: { not: keepSessionId } },
      data: { revokedAt: now, revokeReason: reason },
    });
    await this.prisma.pushToken.deleteMany({
      where: { userId, OR: [{ sessionId: null }, { sessionId: { not: keepSessionId } }] },
    });
    return res.count;
  }
}
