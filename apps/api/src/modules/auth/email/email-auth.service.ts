import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IdentityProvider, Prisma, UserRole } from '@prisma/client';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../../prisma.service';
import { audit } from '../../business/memberships';
import type { ClientContext } from '../client-context';
import { STAFF_ROLES } from '../permissions';
import { SessionsService } from '../sessions.service';
import { AuthService } from '../auth.service';
import { EMAIL_SENDER, type EmailLocale, type EmailSender } from './email-sender';

export const CODE_TTL_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 5;
export const RESEND_AFTER_SEC = 60;
/** Codes asked for in the last 24 hours, at most. */
export const DAILY_CAPS = { email: 10, ip: 30, device: 10 } as const;
const DAY_MS = 86_400_000;

/** What the caller knows about who is asking (for the daily caps). */
export type Requester = { ip?: string | null; deviceId?: string | null };

/** The same answer for every wrong, expired, used or unknown code or account. */
const invalid = () =>
  new HttpException({ statusCode: 400, code: 'INVALID_CODE', message: 'The code is wrong or has expired' }, 400);
const tooMany = () =>
  new HttpException({ statusCode: 429, code: 'TOO_MANY_REQUESTS', message: 'Too many codes requested, try again later' }, 429);

/**
 * Email-code sign-in (ADR-075, part A2). One flow for sign-up and sign-in:
 * a new verified email creates a USER; a known one signs in. Nothing here
 * reveals whether an account exists.
 */
@Injectable()
export class EmailAuthService {
  private readonly log = new Logger(EmailAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly config: ConfigService,
    @Inject(EMAIL_SENDER) private readonly sender: EmailSender,
  ) {}

  /** HMAC of the code, bound to the address; the code itself is never stored. */
  hashCode(email: string, code: string): string {
    const key = this.config.get<string>('AUTH_CODE_SECRET') || this.config.getOrThrow<string>('JWT_SECRET');
    return createHmac('sha256', key).update(`login-code:${email}:${code}`).digest('hex');
  }

  /**
   * POST /auth/email/start. Always `{ resendAfterSec }` (HTTP 202 from the
   * controller) whether or not the account exists. 429 only for the daily
   * caps, which apply to every address alike.
   */
  async start(
    emailInput: string,
    locale: EmailLocale = 'ar',
    who: Requester = {},
    now = new Date(),
  ): Promise<{ resendAfterSec: number }> {
    const email = emailInput.trim().toLowerCase();
    const since = new Date(now.getTime() - DAY_MS);

    const last = await this.prisma.loginCode.findFirst({
      where: { email },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last) {
      const wait = Math.ceil((last.createdAt.getTime() + RESEND_AFTER_SEC * 1000 - now.getTime()) / 1000);
      // Inside the cooldown: send nothing new, answer the same shape.
      if (wait > 0) return { resendAfterSec: wait };
    }

    const [perEmail, perIp, perDevice] = await Promise.all([
      this.prisma.loginCode.count({ where: { email, createdAt: { gte: since } } }),
      who.ip ? this.prisma.loginCode.count({ where: { ip: who.ip, createdAt: { gte: since } } }) : 0,
      who.deviceId ? this.prisma.loginCode.count({ where: { deviceId: who.deviceId, createdAt: { gte: since } } }) : 0,
    ]);
    if (perEmail >= DAILY_CAPS.email || perIp >= DAILY_CAPS.ip || perDevice >= DAILY_CAPS.device) throw tooMany();

    // Staff and admin sign in with a password and a second factor, never a
    // code (ADR-075). Answer as for any address, send nothing.
    const user = await this.prisma.user.findUnique({ where: { email }, select: { role: true, deletedAt: true } });
    const blocked = !!user && (STAFF_ROLES.includes(user.role) || !!user.deletedAt);

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.$transaction(async (tx) => {
      // A new code invalidates the previous one for the same email.
      await tx.loginCode.updateMany({ where: { email, consumedAt: null }, data: { consumedAt: now } });
      await tx.loginCode.create({
        data: {
          email,
          codeHash: this.hashCode(email, code),
          expiresAt: new Date(now.getTime() + CODE_TTL_MS),
          ip: who.ip ?? null,
          deviceId: who.deviceId ?? null,
          createdAt: now,
        },
      });
    });

    if (!blocked) {
      try {
        await this.sender.sendLoginCode(email, code, locale);
      } catch (e) {
        // Don't tell the caller: it would show the address exists or not.
        this.log.error(`could not send a code: ${e instanceof Error ? e.message : e}`);
      }
    }
    return { resendAfterSec: RESEND_AFTER_SEC };
  }

  /** True when `code` matches the stored hash, in constant time. */
  private matches(stored: string, email: string, code: string): boolean {
    const a = Buffer.from(stored, 'hex');
    const b = Buffer.from(this.hashCode(email, code), 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** POST /auth/email/verify: the session and tokens, plus `isNew`. */
  async verify(emailInput: string, code: string, client: ClientContext, now = new Date()) {
    const email = emailInput.trim().toLowerCase();

    const row = await this.prisma.loginCode.findFirst({
      where: { email, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) throw invalid();

    // Count the try first, atomically: five tries per code, wrong or right.
    const counted = await this.prisma.loginCode.updateMany({
      where: { id: row.id, consumedAt: null, attempts: { lt: MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count !== 1) throw invalid();
    if (!this.matches(row.codeHash, email, code)) throw invalid();

    // One use only, even for two requests racing with the right code.
    const used = await this.prisma.loginCode.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (used.count !== 1) throw invalid();

    const { user, isNew } = await this.findOrCreate(email, now);
    if (user.deletedAt || STAFF_ROLES.includes(user.role)) throw invalid();

    // Sign-in sessions here are for the consumer or Business app, never admin.
    const audience = client.audience === 'business' ? 'business' : 'app';
    const tokens = await this.sessions.start(user, 'owner', { ...client, audience }, now);
    const res = AuthService.response(user, tokens);
    return { data: { ...res.data, isNew } };
  }

  private async findOrCreate(email: string, now: Date) {
    const select = { id: true, role: true, email: true, phone: true, deletedAt: true, emailVerifiedAt: true } as const;
    const touch = async (tx: Prisma.TransactionClient, userId: string) => {
      await tx.userIdentity.upsert({
        where: { provider_providerUserId: { provider: IdentityProvider.email, providerUserId: email } },
        create: { userId, provider: IdentityProvider.email, providerUserId: email, email, emailVerified: true, lastUsedAt: now },
        update: { email, emailVerified: true, lastUsedAt: now },
      });
    };
    const attempt = () =>
      this.prisma.$transaction(async (tx) => {
        const identity = await tx.userIdentity.findUnique({
          where: { provider_providerUserId: { provider: IdentityProvider.email, providerUserId: email } },
          select: { userId: true },
        });
        const existing = await tx.user.findFirst({
          where: identity ? { id: identity.userId } : { email },
          select,
        });
        if (existing) {
          if (existing.deletedAt || STAFF_ROLES.includes(existing.role)) return { user: existing, isNew: false };
          if (!existing.emailVerifiedAt) {
            await tx.user.update({ where: { id: existing.id }, data: { emailVerifiedAt: now } });
          }
          await touch(tx, existing.id);
          return { user: existing, isNew: false };
        }
        const created = await tx.user.create({
          data: { email, emailVerifiedAt: now, role: UserRole.USER },
          select,
        });
        await touch(tx, created.id);
        await audit(tx, { id: created.id, domain: 'business' }, 'user.signed_up', { type: 'User', id: created.id }, {
          after: { role: UserRole.USER, method: 'email' },
        });
        return { user: created, isNew: true };
      });
    try {
      return await attempt();
    } catch (e) {
      // Two first sign-ins racing on the same new email: the loser finds the winner's row.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const r = await attempt();
        return { ...r, isNew: false };
      }
      throw e;
    }
  }
}
