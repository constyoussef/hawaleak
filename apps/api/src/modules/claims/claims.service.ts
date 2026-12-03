import { Injectable, NotFoundException } from '@nestjs/common';
import type { ClaimCodeResponse } from '@hawaleak/types';
import { PrismaService } from '../../prisma.service';
import { CODE_TTL_MS, formatClaimCode, generateClaimCode, hashClaimCode } from './claim-code';

@Injectable()
export class ClaimsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Issue a fresh claim code for a place (staff). Earlier unused codes for the
   * place are revoked. Only the hash is stored; the plain code is returned once.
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
}
