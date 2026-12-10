import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma.service'
import { audit } from '../business/memberships'
import { EVIDENCE_URL_TTL_SECONDS, EvidenceService } from './evidence.service'

@Injectable()
export class PlatformClaimsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: EvidenceService,
  ) {}

  /** GET /platform/claims/:id/evidence */
  async evidence(claimId: string, officerId: string) {
    const claim = await this.prisma.claimRequest.findUnique({
      where: { id: claimId },
      select: { id: true, photoKey: true, evidenceDeletedAt: true },
    })
    if (!claim || !claim.photoKey || claim.evidenceDeletedAt)
      throw new NotFoundException('No evidence for this claim')
    const url = await this.storage.signedViewUrl(claim.photoKey)
    // Audited once the URL exists: a failed signing leaves no "viewed" row.
    await this.prisma.$transaction((tx) =>
      audit(
        tx,
        { id: officerId, domain: 'platform' },
        'evidence.viewed',
        { type: 'ClaimRequest', id: claim.id },
        {},
      ),
    )
    return { data: { url, expiresIn: EVIDENCE_URL_TTL_SECONDS } }
  }
}
