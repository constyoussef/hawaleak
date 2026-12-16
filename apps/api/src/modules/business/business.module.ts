import { Module } from '@nestjs/common';
import { ClaimsModule } from '../claims/claims.module';
import { OnlineClaimsGuard } from '../claims/online-claims.guard';
import { BusinessAccess } from './business-access.service';
import { BusinessesController } from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { InsightsController } from './insights.controller';
import { InsightsService } from './insights.service';
import { DraftsController } from './drafts.controller';
import { DraftsService } from './drafts.service';
import { PlatformBusinessesController } from './platform-businesses.controller';
import { PlatformBusinessesService } from './platform-businesses.service';

/** Businesses, memberships and invites (P1.4), and owner-created drafts (P2.6). */
@Module({
  imports: [ClaimsModule],
  // DraftsController first: `businesses/duplicates` must win over `businesses/:id`.
  controllers: [DraftsController, BusinessesController, InsightsController, PlatformBusinessesController],
  providers: [BusinessAccess, BusinessesService, InsightsService, PlatformBusinessesService, DraftsService, OnlineClaimsGuard],
  exports: [BusinessAccess],
})
export class BusinessModule {}
