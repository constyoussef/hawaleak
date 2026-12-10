import { Module } from '@nestjs/common';
import { BusinessAccess } from './business-access.service';
import { BusinessesController } from './businesses.controller';
import { BusinessesService } from './businesses.service';

/** Businesses, memberships and invites (P1.4). */
@Module({
  controllers: [BusinessesController],
  providers: [BusinessAccess, BusinessesService],
  exports: [BusinessAccess],
})
export class BusinessModule {}
