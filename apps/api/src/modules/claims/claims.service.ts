import { Injectable, NotFoundException } from '@nestjs/common';
import type { ClaimCodeResponse, PlaceOwnerSummary } from '@hawaleak/types';
import { PrismaService } from '../../prisma.service';
import { CODE_TTL_MS, formatClaimCode, generateClaimCode, hashClaimCode } from './claim-code';
import { maskPhone } from './phone-mask';

@Injectable()
export class ClaimsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Issue a fresh claim code for a place (staff). Earlier unused codes for the
   * place are revoked (existing owners are unaffected). Only the hash is stored; the plain code is returned once.
   */
  async issue(placeId: string, staffId: string): Promise<ClaimCodeResponse> {
    const place = await this.prisma.place.findUnique({
      where: { id: placeId },
      select: { id: true },
    });
    if (!place) throw new NotFoundException(`Place ${placeId} not found`);

    const code = generateClaimCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MS);
    await this.prisma.$transaction([
      this.prisma.claimCode.updateMany({
        where: { placeId, usedAt: null, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.claimCode.create({
        data: {
          codeHash: hashClaimCode(code),
          placeId,
          createdById: staffId,
          expiresAt,
        },
      }),
    ]);
    return {
      data: {
        code: formatClaimCode(code),
        expiresAt: expiresAt.toISOString(),
        placeId,
      },
    };
  }

  /** ADMIN: a place's owners, oldest first, with masked phones only. */
  async listOwners(placeId: string): Promise<PlaceOwnerSummary[]> {
    const place = await this.prisma.place.findUnique({ where: { id: placeId }, select: { id: true } });
    if (!place) throw new NotFoundException(`Place ${placeId} not found`);
    return this.owners(placeId);
  }

  /** ADMIN: remove one owner; returns the remaining list. */
  async removeOwner(placeId: string, userId: string): Promise<PlaceOwnerSummary[]> {
    const removed = await this.prisma.placeOwner.deleteMany({ where: { placeId, userId } });
    if (removed.count !== 1) throw new NotFoundException('Owner not found for this place');
    return this.owners(placeId);
  }

  private async owners(placeId: string): Promise<PlaceOwnerSummary[]> {
    const rows = await this.prisma.placeOwner.findMany({
      where: { placeId },
      orderBy: { createdAt: 'asc' },
      select: { userId: true, createdAt: true, user: { select: { phone: true } } },
    });
    return rows.map((r) => ({
      userId: r.userId,
      phoneMasked: maskPhone(r.user.phone),
      claimedAt: r.createdAt.toISOString(),
    }));
  }
}
