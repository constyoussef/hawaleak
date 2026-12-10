import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import type { AuthResponse, AuthUser } from '@hawaleak/types';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma.service';
import { hashClaimCode, normalizeClaimCode } from '../claims/claim-code';
import { ClaimDto } from './dto/claim.dto';
import { LoginDto } from './dto/login.dto';
import { OwnerLoginDto } from './dto/owner-login.dto';
import type { ClientContext } from './client-context';
import { normalizePhone } from './phone';
import { STAFF_ROLES } from './roles.decorator';
import { SessionsService, type IssuedTokens, type SessionKind, type SessionUser } from './sessions.service';

/** Compared against when the account is missing, so timing doesn't reveal it. */
const DUMMY_HASH = bcrypt.hashSync('hawaleak-dummy-password', 10);

/** Owner accounts per place (ADR-012). */
export const MAX_PLACE_OWNERS = 3;

type AccountRow = SessionUser;

/** A client that sends nothing (installed apps, old admin): today's behaviour. */
const LEGACY_CLIENT: ClientContext = { refresh: false, audience: 'app' };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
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

  /** Staff-only login for the admin panel and the staff field tool. */
  async login(dto: LoginDto, client: ClientContext = LEGACY_CLIENT) {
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
    return this.respond(user, 'staff', client);
  }

  /** Place-owner login by phone. */
  async ownerLogin(dto: OwnerLoginDto, client: ClientContext = LEGACY_CLIENT) {
    const phone = normalizePhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    const ok = await bcrypt.compare(dto.password, user?.password ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Invalid credentials');
    if (user.role !== UserRole.PLACE_OWNER) {
      throw new ForbiddenException('Not an owner account');
    }
    return this.respond(user, 'owner', client);
  }

  /**
   * Redeem a claim card: a new phone creates the owner account, an existing
   * owner's phone (with the right password) gains the place as a co-owner
   * (max 3, no duplicates). The code is consumed in the same transaction.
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

    const existing = await this.prisma.user.findUnique({ where: { phone } });
    let passwordHash: string | null = null;
    if (existing) {
      const ok = await bcrypt.compare(dto.password, existing.password);
      // Staff (or any non-owner) accounts can never be claimed into.
      if (!ok || existing.role !== UserRole.PLACE_OWNER) throw new UnauthorizedException('Invalid credentials');
    } else {
      passwordHash = await bcrypt.hash(dto.password, 10);
    }

    // Two first-time claims racing on the same new phone: the unique index
    // stops the second account; answer cleanly instead of with a 500.
    const user = await (async () => {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const owner =
            existing ??
            (await tx.user.create({
              data: { phone, password: passwordHash!, role: UserRole.PLACE_OWNER },
              select: { id: true, role: true, email: true, phone: true },
            }));
          const placeId = claimCode.placeId;
          // Serialise concurrent claims on this place so the max-owners check
          // and the insert below cannot interleave.
          await tx.$executeRaw`SELECT id FROM "Place" WHERE id = ${placeId} FOR UPDATE`;
          // Both refusals happen before the code is consumed; the throw rolls
          // the transaction back (including a just-created account).
          const already = await tx.placeOwner.findUnique({
            where: { placeId_userId: { placeId, userId: owner.id } },
            select: { id: true },
          });
          if (already) throw new ConflictException('Already an owner of this place');
          const count = await tx.placeOwner.count({ where: { placeId } });
          if (count >= MAX_PLACE_OWNERS) {
            throw new ConflictException('This place already has the maximum number of owners');
          }
          // Race-safe single use: only one concurrent redeemer gets count === 1.
          const claimed = await tx.claimCode.updateMany({
            where: { id: claimCode.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
            data: { usedAt: now, usedById: owner.id },
          });
          if (claimed.count !== 1) throw invalid();
          try {
            await tx.placeOwner.create({ data: { placeId, userId: owner.id, claimCodeId: claimCode.id } });
          } catch (e) {
            // The unique (placeId, userId) index caught a duplicate the check missed.
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
              throw new ConflictException('Already an owner of this place');
            }
            throw e;
          }
          return owner;
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw new ConflictException('This phone was just registered; sign in, then claim again');
        }
        throw e;
      }
    })();
    return this.respond(user, 'owner', client);
  }
}
