import { Module } from '@nestjs/common';
import { DoctorsModule } from '../doctors/doctors.module';
import { PlacesModule } from '../places/places.module';
import { OwnerController } from './owner.controller';
import { OwnerService } from './owner.service';
import { ChangesModule } from '../changes/changes.module';

@Module({
  imports: [PlacesModule, DoctorsModule, ChangesModule],
  controllers: [OwnerController],
  providers: [OwnerService],
})
export class OwnerModule {}
