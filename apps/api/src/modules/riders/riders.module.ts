import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { RiderGuard } from './rider.guard'
import { RidersAuthController } from './riders.controller'
import { RiderTasksController } from './rider-tasks.controller'
import { RiderTasksService } from './rider-tasks.service'
import { RidersEnabledGuard } from './riders-enabled.guard'
import { RidersService } from './riders.service'

@Module({
  imports: [AuthModule],
  controllers: [RidersAuthController, RiderTasksController],
  providers: [RidersService, RiderTasksService, RiderGuard, RidersEnabledGuard],
  exports: [RidersService, RiderGuard],
})
export class RidersModule {}
