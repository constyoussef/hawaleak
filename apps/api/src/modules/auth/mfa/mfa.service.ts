import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { Prisma, UserRole, type MfaFactor } from '@prisma/client'
import type { MfaChallenge, MfaSetup, MfaStatus } from '@hawaleak/types'
import { createHmac } from 'node:crypto'
import { PrismaService } from '../../../prisma.service'
import { audit } from '../../business/memberships'
import { mfaRequired } from '../permissions'
import { hashBackupCode, newBackupCodes, normalizeBackupCode } from './backup-codes'
import { open, parseMfaKey, seal } from './secret-box'
import { matchTotp, newTotpSecret, otpauthUri } from './totp'

/** `verify`: enter a code; `enroll`: set up an authenticator first (required mode). */
export type MfaPurpose = MfaChallenge['mfa']

/** Wrong codes in a row before code entry locks. */
export const MFA_MAX_FAILURES = 5
export const MFA_LOCK_MS = 15 * 60_000
/** How long the password step stays good for the code step. */
export const CHALLENGE_TTL_S = 5 * 60
const CHALLENGE_AUDIENCE = 'mfa-challenge'

type ChallengePayload = { sub: string; purpose: MfaPurpose }

/**
 * A wrong code at sign-in is a 401 (not signed in yet). Signed in, it is a
 * 400: the session is fine, and the admin web reads any 401 as "session
 * over" and signs the user out.
 */
const wrongLoginCode = () => new UnauthorizedException('Invalid code')
const wrongCode = () => new BadRequestException('Invalid code')
const stepExpired = () => new UnauthorizedException('Sign-in step expired; sign in again')

/**
 * Admin two-step sign-in (P1.6): TOTP with 8 one-time backup codes. The
 * secret is sealed with `MFA_KEY`. Sign-in on the admin app asks for a code
 * once the account has a factor; with `MFA_REQUIRED=on`, an ADMIN without
 * one must set it up before signing in.
 */
@Injectable()
export class MfaService {
  private readonly key: Buffer | null
  private readonly challengeSecret: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.key = parseMfaKey(config.get<string>('MFA_KEY'))
    // Derived from JWT_SECRET but different from it, so a challenge can
    // never pass as an access token (tokens without `sid` are still accepted).
    this.challengeSecret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('mfa-challenge')
      .digest('hex')
  }

  get required() {
    return mfaRequired()
  }

  private sealKey(): Buffer {
    if (!this.key) throw new ServiceUnavailableException('Two-step sign-in is not configured (MFA_KEY)')
    return this.key
  }

  // ── Sign-in ──────────────────────────────────────────────────────────

  /** What an admin-app sign-in must do after the password, or null. */
  async loginStep(user: { id: string; role: UserRole }): Promise<MfaPurpose | null> {
    const factor = await this.prisma.mfaFactor.findUnique({ where: { userId: user.id }, select: { enabledAt: true } })
    if (factor?.enabledAt) return 'verify'
    if (user.role === UserRole.ADMIN && this.required) return 'enroll'
    return null
  }

  async challenge(userId: string, purpose: MfaPurpose, now = new Date()): Promise<MfaChallenge> {
    const mfaToken = await this.jwt.signAsync({ sub: userId, purpose } satisfies ChallengePayload, {
      secret: this.challengeSecret,
      expiresIn: CHALLENGE_TTL_S,
      audience: CHALLENGE_AUDIENCE,
    })
    return { mfa: purpose, mfaToken, expiresAt: new Date(now.getTime() + CHALLENGE_TTL_S * 1000).toISOString() }
  }

  /** The account a challenge token was issued to, if it is still good for one of `purposes`. */
  async readChallenge(token: string, purposes: MfaPurpose[]): Promise<string> {
    const payload = await this.jwt
      .verifyAsync<ChallengePayload>(token, { secret: this.challengeSecret, audience: CHALLENGE_AUDIENCE })
      .catch(() => null)
    if (!payload?.sub || !purposes.includes(payload.purpose)) throw stepExpired()
    return payload.sub
  }

  /** The code step of sign-in: a TOTP code or a backup code. */
  async verifyLogin(userId: string, code: string, now = new Date()) {
    const factor = await this.prisma.mfaFactor.findUnique({ where: { userId } })
    if (!factor?.enabledAt) throw stepExpired()
    if (!(await this.check(factor, code, { backup: true, now }))) throw wrongLoginCode()
  }

  // ── Settings ─────────────────────────────────────────────────────────

  async status(userId: string): Promise<MfaStatus> {
    const factor = await this.prisma.mfaFactor.findUnique({
      where: { userId },
      select: { enabledAt: true, _count: { select: { backupCodes: { where: { usedAt: null } } } } },
    })
    return {
      enabled: !!factor?.enabledAt,
      enabledAt: factor?.enabledAt?.toISOString() ?? null,
      backupCodesLeft: factor?.enabledAt ? factor._count.backupCodes : 0,
      required: this.required,
    }
  }

  /**
   * Start (or restart) setup: a new secret, not active until `enable`
   * sees a correct code from it. Refused while a factor is active.
   */
  async setup(user: { id: string; email: string | null }): Promise<MfaSetup> {
    const key = this.sealKey()
    const existing = await this.prisma.mfaFactor.findUnique({ where: { userId: user.id }, select: { enabledAt: true } })
    if (existing?.enabledAt) throw new ConflictException('Two-step sign-in is already on')
    const secret = newTotpSecret()
    const data = { secret: seal(key, secret), enabledAt: null, lastStep: null, failures: 0, lockedUntil: null }
    await this.prisma.mfaFactor.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data })
    return { secret, otpauthUri: otpauthUri(secret, user.email ?? user.id) }
  }

  /**
   * Turn the factor on with a first correct code. Returns the backup
   * codes, shown once. Every other session of the account ends: they were
   * opened with the password alone. `sessionId`, the session asking (from
   * settings), stays open and counts as checked.
   */
  async enable(userId: string, code: string, opts: { sessionId?: string; now?: Date } = {}) {
    const now = opts.now ?? new Date()
    const factor = await this.prisma.mfaFactor.findUnique({ where: { userId } })
    if (!factor) throw new BadRequestException('Start setup first')
    if (factor.enabledAt) throw new ConflictException('Two-step sign-in is already on')
    if (!(await this.check(factor, code, { backup: false, now }))) throw wrongCode()

    const codes = newBackupCodes()
    await this.prisma.$transaction(async (tx) => {
      await tx.mfaFactor.update({ where: { userId }, data: { enabledAt: now } })
      await this.replaceBackupCodes(tx, userId, codes)
      if (opts.sessionId) {
        await tx.session.updateMany({ where: { id: opts.sessionId, userId }, data: { mfaAt: now } })
      }
      await tx.session.updateMany({
        where: { userId, revokedAt: null, ...(opts.sessionId && { id: { not: opts.sessionId } }) },
        data: { revokedAt: now, revokeReason: 'mfa_enabled' },
      })
      await audit(tx, { id: userId, domain: 'platform' }, 'mfa.enabled', { type: 'User', id: userId }, {})
    })
    return { backupCodes: codes }
  }

  /** New backup codes (the old ones stop working), after a correct code. */
  async regenerateBackupCodes(userId: string, code: string, now = new Date()) {
    const factor = await this.activeFactor(userId)
    if (!(await this.check(factor, code, { backup: true, now }))) throw wrongCode()
    const codes = newBackupCodes()
    await this.prisma.$transaction(async (tx) => {
      await this.replaceBackupCodes(tx, userId, codes)
      await audit(tx, { id: userId, domain: 'platform' }, 'mfa.backup_codes_replaced', { type: 'User', id: userId }, {})
    })
    return { backupCodes: codes }
  }

  /** Turn it off, after a correct code. Refused while it is required. */
  async disable(userId: string, code: string, now = new Date()) {
    if (this.required) throw new ForbiddenException('Two-step sign-in is required for admins')
    const factor = await this.activeFactor(userId)
    if (!(await this.check(factor, code, { backup: true, now }))) throw wrongCode()
    await this.prisma.$transaction(async (tx) => {
      await tx.mfaFactor.delete({ where: { userId } })
      await audit(tx, { id: userId, domain: 'platform' }, 'mfa.disabled', { type: 'User', id: userId }, {})
    })
  }

  // ── Internals ────────────────────────────────────────────────────────

  private async activeFactor(userId: string) {
    const factor = await this.prisma.mfaFactor.findUnique({ where: { userId } })
    if (!factor?.enabledAt) throw new BadRequestException('Two-step sign-in is off')
    return factor
  }

  private async replaceBackupCodes(tx: Prisma.TransactionClient, userId: string, codes: string[]) {
    await tx.mfaBackupCode.deleteMany({ where: { userId } })
    await tx.mfaBackupCode.createMany({
      data: codes.map((c) => ({ userId, codeHash: hashBackupCode(userId, normalizeBackupCode(c)!) })),
    })
  }

  /**
   * Check a code against the factor. A TOTP code is accepted once (its
   * time step must be newer than the last one used); a backup code once.
   * Wrong codes count; at MFA_MAX_FAILURES, code entry locks for
   * MFA_LOCK_MS. Returns false for a wrong code, throws 429 while locked.
   */
  private async check(factor: MfaFactor, input: string, opts: { backup: boolean; now: Date }): Promise<boolean> {
    const { now } = opts
    if (factor.lockedUntil && factor.lockedUntil > now) {
      throw new HttpException('Too many wrong codes; try again later', HttpStatus.TOO_MANY_REQUESTS)
    }
    const userId = factor.userId
    const ok = { failures: 0, lockedUntil: null }

    const step = matchTotp(open(this.sealKey(), factor.secret), input.replace(/\s/g, ''), now)
    if (step !== null) {
      // Single use under concurrency: only one caller moves lastStep forward.
      const res = await this.prisma.mfaFactor.updateMany({
        where: { userId, OR: [{ lastStep: null }, { lastStep: { lt: step } }] },
        data: { lastStep: step, ...ok },
      })
      if (res.count === 1) return true
    } else if (opts.backup) {
      const normalized = normalizeBackupCode(input)
      if (normalized) {
        const used = await this.prisma.mfaBackupCode.updateMany({
          where: { userId, codeHash: hashBackupCode(userId, normalized), usedAt: null },
          data: { usedAt: now },
        })
        if (used.count === 1) {
          await this.prisma.mfaFactor.update({ where: { userId }, data: ok })
          return true
        }
      }
    }

    const after = await this.prisma.mfaFactor.update({
      where: { userId },
      data: { failures: { increment: 1 } },
      select: { failures: true },
    })
    if (after.failures >= MFA_MAX_FAILURES) {
      await this.prisma.mfaFactor.update({
        where: { userId },
        data: { failures: 0, lockedUntil: new Date(now.getTime() + MFA_LOCK_MS) },
      })
    }
    return false
  }
}
