import { Module } from '@nestjs/common';
import { PlacesService } from './places.service';
import { AreaModule } from '../area/area.module';
import { CategoriesModule } from '../categories/categories.module';
import { PlacesController } from './places.controller';

@Module({
  imports: [AreaModule, CategoriesModule],
  controllers: [PlacesController],
  providers: [PlacesService],
  exports: [PlacesService],
})
export class PlacesModule {}
