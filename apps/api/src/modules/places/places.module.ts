import { Module } from '@nestjs/common';
import { PlacesService } from './places.service';
import { PlacesDiscoveryService } from './places-discovery.service';
import { PlacesQaService } from './places-qa.service';
import { PlacesEngagementService } from './places-engagement.service';
import { PlaceCategoryService } from './place-category.service';
import { AreaModule } from '../area/area.module';
import { CategoriesModule } from '../categories/categories.module';
import { PlacesController } from './places.controller';
import { LocationModule } from '../location/location.module';
import { ChangesModule } from '../changes/changes.module';

@Module({
  imports: [AreaModule, CategoriesModule, ChangesModule, LocationModule],
  controllers: [PlacesController],
  providers: [PlacesService, PlacesDiscoveryService, PlacesQaService, PlacesEngagementService, PlaceCategoryService],
  exports: [PlacesService, PlacesDiscoveryService],
})
export class PlacesModule {}
