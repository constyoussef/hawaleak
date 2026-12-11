import { Module } from '@nestjs/common'
import { AreaModule } from '../area/area.module'
import { TargetsController } from './targets.controller'
import { TargetsService } from './targets.service'

/** Plan targets for the Week 13 review (read-only, ADMIN). */
@Module({
  imports: [AreaModule],
  controllers: [TargetsController],
  providers: [TargetsService],
})
export class TargetsModule {}
