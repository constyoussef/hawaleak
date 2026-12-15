import { Module } from '@nestjs/common'
import { AreaModule } from '../area/area.module'
import { BuildingsController } from './buildings.controller'
import { BuildingsService } from './buildings.service'

@Module({
  imports: [AreaModule],
  controllers: [BuildingsController],
  providers: [BuildingsService],
  exports: [BuildingsService],
})
export class BuildingsModule {}
