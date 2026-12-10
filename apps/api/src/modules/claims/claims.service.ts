import { Injectable, NotFoundException } from '@nestjs/common';
import type { ClaimCodeResponse, PlaceOwnerSummary } from '@hawaleak/types';
import { MembershipStatus } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { lockBusiness, removeMembership } from '../business/memberships';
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

  /**
   * ADMIN: the members of the place's business (P1.4: memberships, not
   * PlaceOwner), oldest first, with masked phones only.
   */
  async listOwners(placeId: string): Promise<PlaceOwnerSummary[]> {
    const place = await this.prisma.place.findUnique({ where: { id: placeId }, select: { businessId: true } });
    if (!place) throw new NotFoundException(`Place ${placeId} not found`);
    return this.owners(place.businessId);
  }

  /**
   * ADMIN: remove one member; returns the remaining list. Removing the Owner
   * promotes the oldest Admin to Owner (audited); with no Admin left the
   * business has no Owner until the next card claim.
   */
  async removeOwner(placeId: string, userId: string, adminId: string): Promise<PlaceOwnerSummary[]> {
    const notFound = () => new NotFoundException('Owner not found for this place');
    const businessId = await this.prisma.$transaction(async (tx) => {
      const place = await tx.place.findUnique({ where: { id: placeId }, select: { businessId: true } });
      if (!place?.businessId) throw notFound();
      await lockBusiness(tx, place.businessId);
      const m = await tx.businessMembership.findFirst({
        where: { businessId: place.businessId, userId, status: MembershipStatus.ACTIVE },
        select: { id: true, businessId: true, role: true },
      });
      if (!m) throw notFound();
      await removeMembership(tx, m, { id: adminId, domain: 'platform' }, { reason: 'Removed by a Hawaleak admin', promote: true });
      return place.businessId;
    });
    return this.owners(businessId);
  }

  private async owners(businessId: string | null): Promise<PlaceOwnerSummary[]> {
    if (!businessId) return [];
    const rows = await this.prisma.businessMembership.findMany({
      where: { businessId, status: MembershipStatus.ACTIVE },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { userId: true, createdAt: true, user: { select: { phone: true } } },
    });
    return rows.map((r) => ({
      userId: r.userId,
      phoneMasked: maskPhone(r.user.phone),
      claimedAt: r.createdAt.toISOString(),
    }));
  }
}
