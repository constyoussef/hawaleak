import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { BusinessRole, ClaimChannel, ClaimStatus, MembershipStatus, Prisma, UserRole } from '@prisma/client';
import type { AuthResponse, AuthUser, MfaBackupCodes, MfaChallengeResponse, MfaSetup } from '@hawaleak/types';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { AcceptInviteDto } from '../business/dto/business.dto';
import { markVerified } from '../business/lifecycle';
import { CARD_SOURCES, audit, isMember, joinBusiness, lockBusiness, lockPlaceBusiness } from '../business/memberships';
import { hashClaimCode, normalizeClaimCode } from '../claims/claim-code';
import { ClaimDto } from './dto/claim.dto';
import { LoginDto } from './dto/login.dto';
import { MfaChallengeDto, MfaLoginDto } from './dto/mfa.dto';
import { MfaService } from './mfa/mfa.service';
import { OwnerLoginDto } from './dto/owner-login.dto';
import { OwnerSignupDto } from './dto/owner-signup.dto';
import type { ClientContext } from './client-context';
import { normalizePhone } from './phone';
import { STAFF_ROLES } from './permissions';
import { SessionsService, type IssuedTokens, type SessionKind, type SessionUser } from './sessions.service';

/** Compared against when the account is missing, so timing doesn't reveal it. */
const DUMMY_HASH = bcrypt.hashSync('hawaleak-dummy-password', 10);

/** Card-created members per business (ADR-012; P1.4 counts memberships). */
export const MAX_PLACE_OWNERS = 3;

const ALREADY_OWNER = 'Already an owner of this place';
const ALREADY_MEMBER = 'Already a member of this business';

type AccountRow = SessionUser;

/** A client that sends nothing (installed apps, old admin): today's behaviour. */
const LEGACY_CLIENT: ClientContext = { refresh: false, audience: 'app' };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly mfa: MfaService,
  ) {}

  /** The response every sign-in route returns (and refresh, with a new pair). */
  static response(user: AccountRow, tokens: IssuedTokens): AuthResponse {
    return {
      data: {
        ...tokens,
        // Prisma's and @hawaleak/types' UserRole are the same string union.
        user: { id: user.id, role: user.role as unknown as AuthUser['role'], email: user.email ?? null, phone: user.phone ?? null },
      },
    };
  }

  private async respond(user: AccountRow, kind: SessionKind, client: ClientContext): Promise<AuthResponse> {
    return AuthService.response(user, await this.sessions.start(user, kind, client));
  }

  /** Rotate a refresh token (POST /auth/refresh). */
  async refresh(refreshToken: string): Promise<AuthResponse> {
    const { user, ...tokens } = await this.sessions.refresh(refreshToken);
    return AuthService.response(user, tokens);
  }

  /**
   * Staff-only login for the admin panel and the staff field tool. On the
   * admin app, an account with two-step sign-in (or an ADMIN without it
   * while it is required) gets a challenge instead of tokens (P1.6). The
   * mobile app never does: its tokens can't reach admin-app permissions.
   */
  async login(dto: LoginDto, client: ClientContext = LEGACY_CLIENT): Promise<AuthResponse | MfaChallengeResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    // Same error for unknown email and wrong password — don't leak which.
    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!STAFF_ROLES.includes(user.role)) {
      throw new ForbiddenException('Not allowed to access the admin panel');
    }
    if (client.audience === 'admin') {
      const step = await this.mfa.loginStep(user);
      if (step) return { data: await this.mfa.challenge(user.id, step) };
    }
    return this.respond(user, 'staff', client);
  }

  /** The staff account behind a challenge, still allowed to sign in. */
  private async challengedStaff(userId: string): Promise<AccountRow> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, email: true, phone: true },
    });
    if (!user || !STAFF_ROLES.includes(user.role)) throw new UnauthorizedException('Invalid credentials');
    return user;
  }

  /** POST /auth/login/mfa: the code step; opens an admin-app session marked as checked. */
  async loginMfa(dto: MfaLoginDto, client: ClientContext = LEGACY_CLIENT): Promise<AuthResponse> {
    // `enroll` too: after enrolling during sign-in, the next code finishes it.
    const userId = await this.mfa.readChallenge(dto.mfaToken, ['verify', 'enroll']);
    await this.mfa.verifyLogin(userId, dto.code);
    const user = await this.challengedStaff(userId);
    const tokens = await this.sessions.start(user, 'staff', { ...client, audience: 'admin' }, new Date(), { mfa: true });
    return AuthService.response(user, tokens);
  }

  /** POST /auth/login/mfa/setup (required mode, not yet enrolled). */
  async loginMfaSetup(dto: MfaChallengeDto): Promise<{ data: MfaSetup }> {
    const user = await this.challengedStaff(await this.mfa.readChallenge(dto.mfaToken, ['enroll']));
    return { data: await this.mfa.setup(user) };
  }

  /** POST /auth/login/mfa/enable: turns it on; the sign-in then needs the next code. */
  async loginMfaEnable(dto: MfaLoginDto): Promise<{ data: MfaBackupCodes }> {
    const user = await this.challengedStaff(await this.mfa.readChallenge(dto.mfaToken, ['enroll']));
    return { data: await this.mfa.enable(user.id, dto.code) };
  }

  /** Place-owner login by phone. */
  async ownerLogin(dto: OwnerLoginDto, client: ClientContext = LEGACY_CLIENT) {
    const phone = normalizePhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    const ok = await bcrypt.compare(dto.password, user?.password ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Invalid credentials');
    // A USER (signed up in the app, P2.8) may follow their claims and drafts.
    if (user.role !== UserRole.PLACE_OWNER && user.role !== UserRole.USER) {
      throw new ForbiddenException('Not an owner account');
    }
    return this.respond(user, 'owner', client);
  }

  /**
   * Sign-up for a new owner with no card (P2.8): phone and password, no SMS
   * code yet. Creates a plain USER, who can do nothing beyond claims and
   * drafts until an officer approves (the officer's call to the listed number
   * is the real check, D1). A taken phone gets the same 409 whatever the
   * account is, including when two sign-ups race on the unique index.
   */
  async ownerSignup(dto: OwnerSignupDto, client: ClientContext = LEGACY_CLIENT) {
    const phone = normalizePhone(dto.phone);
    const taken = () => new ConflictException('This phone number is already registered');
    if (await this.prisma.user.findUnique({ where: { phone }, select: { id: true } })) throw taken();
    const password = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { phone, password, role: UserRole.USER },
          select: { id: true, role: true, email: true, phone: true },
        });
        await audit(tx, { id: created.id, domain: 'business' }, 'user.signed_up', { type: 'User', id: created.id }, {
          after: { role: UserRole.USER },
        });
        return created;
      });
      return this.respond(user, 'owner', client);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw taken();
      throw e;
    }
  }

  /**
   * Check the phone and password of a code redeemer: an existing owner
   * account must give its password; a new phone gets a password hash for the
   * account the transaction creates.
   */
  private async redeemer(phone: string, password: string) {
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) {
      const ok = await bcrypt.compare(password, existing.password);
      // Staff (or any non-owner) accounts can never be claimed into.
      if (!ok || existing.role !== UserRole.PLACE_OWNER) throw new UnauthorizedException('Invalid credentials');
      return { phone, existing, passwordHash: null };
    }
    return { phone, existing: null, passwordHash: await bcrypt.hash(password, 10) };
  }

  /**
   * Run a redemption: create the account if needed, then `join` in the same
   * transaction. Two first-time redemptions racing on the same new phone:
   * the unique index stops the second account; answer cleanly, not with a 500.
   */
  private async redeem(
    r: Awaited<ReturnType<AuthService['redeemer']>>,
    join: (tx: Prisma.TransactionClient, user: AccountRow) => Promise<void>,
  ): Promise<AccountRow> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user =
          r.existing ??
          (await tx.user.create({
            data: { phone: r.phone, password: r.passwordHash!, role: UserRole.PLACE_OWNER },
            select: { id: true, role: true, email: true, phone: true },
          }));
        // A refusal inside `join` rolls back everything, a new account included.
        await join(tx, user);
        return user;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('This phone was just registered; sign in, then claim again');
      }
      throw e;
    }
  }

  /**
   * Redeem a claim card: a new phone creates the owner account, an existing
   * owner's phone (with the right password) joins the place's business. The
   * first member becomes its Owner, later ones Admins (P1.4); at most 3
   * card-created members, no duplicates. The code is consumed in the same
   * transaction.
   */
  async claim(dto: ClaimDto, client: ClientContext = LEGACY_CLIENT) {
    const code = normalizeClaimCode(dto.code);
    if (!code) throw new BadRequestException('Invalid code');
    const phone = normalizePhone(dto.phone);

    // One message for unknown / used / revoked / expired — don't leak which.
    const invalid = () => new BadRequestException('Invalid or expired code');
    const now = new Date();
    const claimCode = await this.prisma.claimCode.findUnique({ where: { codeHash: hashClaimCode(code) } });
    if (!claimCode || claimCode.usedAt || claimCode.revokedAt || claimCode.expiresAt <= now) throw invalid();

    const user = await this.redeem(await this.redeemer(phone, dto.password), async (tx, owner) => {
      // Locks the place and its business (creating one if the place has
      // none), so concurrent claims can't interleave the checks below.
      const businessId = await lockPlaceBusiness(tx, claimCode.placeId);
      if (!businessId) throw invalid();
      // Both refusals happen before the code is consumed.
      if (await isMember(tx, businessId, owner.id)) throw new ConflictException(ALREADY_OWNER);
      const count = await tx.businessMembership.count({
        where: { businessId, status: MembershipStatus.ACTIVE, source: { in: CARD_SOURCES } },
      });
      if (count >= MAX_PLACE_OWNERS) {
        throw new ConflictException('This place already has the maximum number of owners');
      }
      // Race-safe single use: only one concurrent redeemer gets count === 1.
      const claimed = await tx.claimCode.updateMany({
        where: { id: claimCode.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now, usedById: owner.id },
      });
      if (claimed.count !== 1) throw invalid();
      const hasOwner = await tx.businessMembership.count({
        where: { businessId, status: MembershipStatus.ACTIVE, role: BusinessRole.OWNER },
      });
      await joinBusiness(tx, {
        businessId,
        userId: owner.id,
        role: hasOwner ? BusinessRole.ADMIN : BusinessRole.OWNER,
        source: 'CARD',
        placeIds: [],
        actor: { id: owner.id, domain: 'business' },
        reason: `Claim card for place ${claimCode.placeId}`,
        conflictMessage: ALREADY_OWNER,
      });
      // The card is the proof: an APPROVED claim request (no decider) and a
      // verified business.
      await tx.claimRequest.create({
        data: {
          businessId,
          placeId: claimCode.placeId,
          claimantId: owner.id,
          channel: ClaimChannel.CARD,
          status: ClaimStatus.APPROVED,
          claimCodeId: claimCode.id,
          decidedAt: now,
        },
      });
      await markVerified(tx, {
        businessId,
        actor: { id: owner.id, domain: 'business' },
        reason: `Claim card for place ${claimCode.placeId}`,
      });
    });
    return this.respond(user, 'owner', client);
  }

  /**
   * Accept a business invite (P1.4): the same flow as a claim card, joining
   * with the invite's role and branches. Possessing the code is the proof.
   */
  async acceptInvite(dto: AcceptInviteDto, client: ClientContext = LEGACY_CLIENT) {
    const code = normalizeClaimCode(dto.code);
    if (!code) throw new BadRequestException('Invalid code');
    const phone = normalizePhone(dto.phone);
    const invalid = () => new BadRequestException('Invalid or expired code');
    const now = new Date();
    const invite = await this.prisma.businessInvite.findUnique({ where: { codeHash: hashClaimCode(code) } });
    if (!invite || invite.usedAt || invite.revokedAt || invite.expiresAt <= now) throw invalid();

    const user = await this.redeem(await this.redeemer(phone, dto.password), async (tx, member) => {
      await lockBusiness(tx, invite.businessId);
      if (await isMember(tx, invite.businessId, member.id)) throw new ConflictException(ALREADY_MEMBER);
      const used = await tx.businessInvite.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now, usedById: member.id },
      });
      if (used.count !== 1) throw invalid();
      // A branch deleted since the invite was made is dropped from the limit;
      // if none is left, the invite is no longer valid.
      let placeIds = invite.placeIds;
      if (placeIds.length) {
        const live = await tx.place.findMany({
          where: { id: { in: placeIds }, businessId: invite.businessId },
          select: { id: true },
        });
        placeIds = live.map((p) => p.id);
        if (!placeIds.length) throw invalid();
      }
      await joinBusiness(tx, {
        businessId: invite.businessId,
        userId: member.id,
        role: invite.role,
        source: 'INVITE',
        placeIds,
        actor: { id: member.id, domain: 'business' },
        reason: `Invite ${invite.id}`,
        conflictMessage: ALREADY_MEMBER,
      });
    });
    return this.respond(user, 'owner', client);
  }
}
