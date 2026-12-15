import { Module } from '@nestjs/common'
import { AreaModule } from '../area/area.module'
import { ChangesModule } from '../changes/changes.module'
import { ClaimsModule } from '../claims/claims.module'
import { LocationController, PlaceLocationHistoryController } from './location.controller'
import { LocationQueryService } from './location-query.service'
import { LocationService } from './location.service'

/**
 * Location evidence, review and trust state (BL2a, ADR-053). Exports only
 * `LocationService` (ADR-044): collectors, owners and public reports (BL2b,
 * BL2c) submit evidence through it and never touch the tables.
 */
@Module({
  imports: [AreaModule, ChangesModule, ClaimsModule],
  controllers: [LocationController, PlaceLocationHistoryController],
  providers: [LocationService, LocationQueryService],
  exports: [LocationService],
})
export class LocationModule {}
