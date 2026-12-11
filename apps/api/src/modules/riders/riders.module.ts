import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { AdminDeliveryController } from './admin-delivery.controller'
import { AdminDeliveryService } from './admin-delivery.service'
import { AdminRidersController } from './admin-riders.controller'
import { AdminRidersService } from './admin-riders.service'
import { RiderGuard } from './rider.guard'
import { RidersAuthController } from './riders.controller'
import { RiderTasksController } from './rider-tasks.controller'
import { RiderTasksService } from './rider-tasks.service'
import { RidersEnabledGuard } from './riders-enabled.guard'
import { RidersService } from './riders.service'

@Module({
  imports: [AuthModule],
  controllers: [RidersAuthController, RiderTasksController, AdminRidersController, AdminDeliveryController],
  providers: [RidersService, RiderTasksService, AdminRidersService, AdminDeliveryService, RiderGuard, RidersEnabledGuard],
  exports: [RidersService, RiderGuard],
})
export class RidersModule {}
