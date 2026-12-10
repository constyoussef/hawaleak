import { Module } from '@nestjs/common';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';
import { EvidenceService } from './evidence.service';
import { PlatformClaimsController } from './platform-claims.controller';
import { PlatformClaimsService } from './platform-claims.service';

@Module({
  controllers: [ClaimsController, PlatformClaimsController],
  providers: [ClaimsService, EvidenceService, PlatformClaimsService],
  exports: [EvidenceService],
})
export class ClaimsModule {}
