import { Module } from '@nestjs/common';
import { BusinessAccess } from './business-access.service';
import { BusinessesController } from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { PlatformBusinessesController } from './platform-businesses.controller';
import { PlatformBusinessesService } from './platform-businesses.service';

/** Businesses, memberships and invites (P1.4). */
@Module({
  controllers: [BusinessesController, PlatformBusinessesController],
  providers: [BusinessAccess, BusinessesService, PlatformBusinessesService],
  exports: [BusinessAccess],
})
export class BusinessModule {}
