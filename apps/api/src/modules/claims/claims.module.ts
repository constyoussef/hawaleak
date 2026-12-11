import { Module } from '@nestjs/common';
import { ClaimantClaimsController } from './claimant-claims.controller';
import { ClaimantClaimsService } from './claimant-claims.service';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';
import { EvidenceService } from './evidence.service';
import { OnlineClaimsGuard } from './online-claims.guard';
import { PlatformClaimsController } from './platform-claims.controller';
import { PlatformClaimsService } from './platform-claims.service';

@Module({
  controllers: [ClaimsController, ClaimantClaimsController, PlatformClaimsController],
  providers: [ClaimsService, ClaimantClaimsService, EvidenceService, OnlineClaimsGuard, PlatformClaimsService],
  exports: [EvidenceService],
})
export class ClaimsModule {}
