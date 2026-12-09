import { Module } from '@nestjs/common';
import { AreaModule } from '../area/area.module';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';
import { ChangesModule } from '../changes/changes.module';

@Module({
  imports: [AreaModule, ChangesModule],
  controllers: [DoctorsController],
  providers: [DoctorsService],
  exports: [DoctorsService],
})
export class DoctorsModule {}
