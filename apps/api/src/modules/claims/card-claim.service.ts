import { BadRequestException, Injectable } from '@nestjs/common'
import type { ClaimCardResult } from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { upgradeToPlaceOwner } from '../business/memberships'
import { hashClaimCode, normalizeClaimCode } from './claim-code'
import { redeemClaimCard } from './card-redeem'

/**
 * Redeeming a claim card from a signed-in account (business plan M2). The
 * card is the proof, so this is not behind `ONLINE_CLAIMS`: the printed-card
 * path always works. The public `POST /auth/owner/claim` still serves new
 * phones and existing owners; this serves an account that already exists
 * and signed up without a card (a plain USER), who it also promotes to
 * PLACE_OWNER, like an approved online claim does.
 */
@Injectable()
export class CardClaimService {
  constructor(private readonly prisma: PrismaService) {}

  async claim(userId: string, rawCode: string, now = new Date()): Promise<ClaimCardResult> {
    const code = normalizeClaimCode(rawCode)
    if (!code) throw new BadRequestException('Invalid code')
    // One message for unknown / used / revoked / expired: don't leak which.
    const invalid = () => new BadRequestException('Invalid or expired code')
    const claimCode = await this.prisma.claimCode.findUnique({ where: { codeHash: hashClaimCode(code) } })
    if (!claimCode || claimCode.usedAt || claimCode.revokedAt || claimCode.expiresAt <= now) throw invalid()

    const businessId = await this.prisma.$transaction(async (tx) => {
      const id = await redeemClaimCard(tx, { id: userId }, claimCode, now, invalid)
      await upgradeToPlaceOwner(tx, userId, { id: userId, domain: 'business' }, `Claim card for place ${claimCode.placeId}`)
      return id
    })
    const claim = await this.prisma.claimRequest.findFirstOrThrow({
      where: { claimCodeId: claimCode.id, claimantId: userId },
      select: { id: true },
    })
    return { data: { businessId, placeId: claimCode.placeId, claimId: claim.id, status: 'APPROVED' } }
  }
}
