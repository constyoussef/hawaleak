import { Module } from '@nestjs/common';
import { AreaController, AreasController } from './area.controller';
import { AreaService } from './area.service';

@Module({
  controllers: [AreaController, AreasController],
  providers: [AreaService],
  exports: [AreaService],
})
export class AreaModule {}
