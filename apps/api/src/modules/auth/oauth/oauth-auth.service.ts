import { HttpException, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { IdentityProvider, Prisma, UserRole } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../../prisma.service';
import { audit } from '../../business/memberships';
import { AuthService } from '../auth.service';
import type { ClientContext } from '../client-context';
import { STAFF_ROLES } from '../permissions';
import { SessionsService } from '../sessions.service';
import { AppleRevoker } from './apple-revoker';
import type { AppleFullNameDto } from './oauth-auth.dto';
import { csv } from './oauth-flags';
import { JwtVerifyError, type JwksVerifier } from './jwks-verifier';

export const GOOGLE_VERIFIER = 'GOOGLE_VERIFIER';
export const APPLE_VERIFIER = 'APPLE_VERIFIER';
export const OAUTH_ENV = 'OAUTH_ENV';

export const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
export const APPLE_ISSUER = 'https://appleid.apple.com';
const RELAY_DOMAIN = '@privaterelay.appleid.com';

/** One answer for a bad token, a refused account, anything: nothing to learn from it. */
const invalid = () =>
  new HttpException({ statusCode: 401, code: 'INVALID_TOKEN', message: 'Sign-in failed' }, 401);

type Who = {
  provider: IdentityProvider;
  sub: string;
  /** Only ever set when the provider vouches for it. */
  email: string | null;
  /** A hidden address: never links to another account. */
  relay: boolean;
  name: string | null;
};

const truthy = (v: unknown) => v === true || v === 'true';
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const cleanName = (raw: string | null) => {
  // eslint-disable-next-line no-control-regex
  const n = raw?.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  return n || null;
};

/**
 * Sign in with Google or Apple (ADR-075, A3 and A4). The ID token is checked
 * against the provider's keys; then: the user already linked to that provider
 * id, else the user with that verified email (linked now), else a new USER.
 * A hidden Apple address never links. Staff and deleted accounts are refused
 * with the same answer as a bad token.
 */
@Injectable()
export class OAuthAuthService {
  private readonly log = new Logger(OAuthAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    @Inject(GOOGLE_VERIFIER) private readonly google: JwksVerifier,
    @Inject(APPLE_VERIFIER) private readonly apple: JwksVerifier,
    @Inject(OAUTH_ENV) private readonly env: NodeJS.ProcessEnv,
    @Optional() private readonly revoker?: AppleRevoker,
  ) {}

  async signInGoogle(idToken: string, client: ClientContext, now = new Date()) {
    const claims = await this.check(this.google, idToken, GOOGLE_ISSUERS, csv(this.env.GOOGLE_CLIENT_IDS));
    const email = str(claims.email)?.toLowerCase() ?? null;
    if (!email || !truthy(claims.email_verified)) throw invalid();
    return this.finish(
      { provider: IdentityProvider.google, sub: claims.sub as string, email, relay: false, name: cleanName(str(claims.name)) },
      client,
      now,
    );
  }

  async signInApple(
    identityToken: string,
    nonce: string,
    fullName: AppleFullNameDto | undefined,
    authorizationCode: string | undefined,
    client: ClientContext,
    now = new Date(),
  ) {
    const claims = await this.check(this.apple, identityToken, [APPLE_ISSUER], csv(this.env.APPLE_BUNDLE_IDS));
    const expected = createHash('sha256').update(nonce).digest('hex');
    if (claims.nonce !== expected) throw invalid();

    const raw = str(claims.email)?.toLowerCase() ?? null;
    const relay = !!raw && (raw.endsWith(RELAY_DOMAIN) || truthy(claims.is_private_email));
    const email = raw && truthy(claims.email_verified) ? raw : null;
    const name = cleanName([fullName?.givenName, fullName?.familyName].filter(Boolean).join(' '));
    const res = await this.finish({ provider: IdentityProvider.apple, sub: claims.sub as string, email, relay, name }, client, now);

    // Keep Apple's refresh token to revoke at deletion. Never fails the sign-in.
    if (authorizationCode && this.revoker) {
      const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      const clientId = aud.find((a): a is string => typeof a === 'string' && csv(this.env.APPLE_BUNDLE_IDS).includes(a));
      const sealed = clientId ? await this.revoker.exchangeCode(authorizationCode, clientId) : null;
      if (sealed) {
        await this.prisma.userIdentity
          .update({
            where: { provider_providerUserId: { provider: IdentityProvider.apple, providerUserId: claims.sub as string } },
            data: { appleTokenSealed: sealed },
          })
          .catch((e) => this.log.warn(`could not store the Apple token: ${e instanceof Error ? e.message : e}`));
      }
    }
    return res;
  }

  private async check(v: JwksVerifier, token: string, issuers: string[], audiences: string[]) {
    if (!audiences.length) throw invalid();
    try {
      return await v.verify(token, { issuers, audiences });
    } catch (e) {
      if (!(e instanceof JwtVerifyError)) this.log.error(`token check failed: ${e instanceof Error ? e.message : e}`);
      else this.log.warn(`token refused: ${e.message}`);
      throw invalid();
    }
  }

  private async finish(who: Who, client: ClientContext, now: Date) {
    const { user, isNew } = await this.findOrCreate(who, now);
    if (user.deletedAt || STAFF_ROLES.includes(user.role)) throw invalid();
    // Sign-in sessions here are for the consumer or Business app, never admin.
    const audience = client.audience === 'business' ? 'business' : 'app';
    const tokens = await this.sessions.start(user, 'owner', { ...client, audience }, now);
    const res = AuthService.response(user, tokens);
    return { data: { ...res.data, isNew } };
  }

  private async findOrCreate(who: Who, now: Date) {
    const select = { id: true, role: true, email: true, phone: true, deletedAt: true, emailVerifiedAt: true, name: true } as const;
    const key = { provider_providerUserId: { provider: who.provider, providerUserId: who.sub } };
    const attempt = () =>
      this.prisma.$transaction(async (tx) => {
        const linked = await tx.userIdentity.findUnique({ where: key, select: { userId: true } });
        let existing = linked ? await tx.user.findUnique({ where: { id: linked.userId }, select }) : null;
        const byEmail = !existing && who.email && !who.relay;
        if (byEmail) existing = await tx.user.findFirst({ where: { email: who.email! }, select });

        if (existing) {
          if (existing.deletedAt || STAFF_ROLES.includes(existing.role)) return { user: existing, isNew: false };
          const data: Prisma.UserUpdateInput = {};
          // A verified address from the provider proves the email, when it is this account's.
          if (who.email && !who.relay && !existing.emailVerifiedAt && existing.email === who.email) data.emailVerifiedAt = now;
          if (who.name && !existing.name) data.name = who.name;
          if (Object.keys(data).length) await tx.user.update({ where: { id: existing.id }, data });
          await tx.userIdentity.upsert({
            where: key,
            create: { userId: existing.id, provider: who.provider, providerUserId: who.sub, email: who.email, emailVerified: !!who.email, lastUsedAt: now },
            update: { email: who.email, emailVerified: !!who.email, lastUsedAt: now },
          });
          return { user: existing, isNew: false };
        }

        // New account. An address someone else already holds is left off.
        const taken = who.email ? await tx.user.findFirst({ where: { email: who.email }, select: { id: true } }) : null;
        const email = who.email && !taken ? who.email : null;
        const created = await tx.user.create({
          data: { email, emailVerifiedAt: email ? now : null, name: who.name, role: UserRole.USER },
          select,
        });
        await tx.userIdentity.create({
          data: { userId: created.id, provider: who.provider, providerUserId: who.sub, email: who.email, emailVerified: !!who.email, lastUsedAt: now },
        });
        await audit(tx, { id: created.id, domain: 'business' }, 'user.signed_up', { type: 'User', id: created.id }, {
          after: { role: UserRole.USER, method: who.provider },
        });
        return { user: created, isNew: true };
      });
    try {
      return await attempt();
    } catch (e) {
      // Two first sign-ins racing: the loser finds the winner's rows.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const r = await attempt();
        return { ...r, isNew: false };
      }
      throw e;
    }
  }
}
