import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { BusinessModule } from '../business/business.module'
import { PushModule } from '../push/push.module'
import { AdminDeliveryRequestsController } from './admin-delivery-requests.controller'
import { BusinessDeliveriesController } from './business-deliveries.controller'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { DeliveryRequestsService } from './delivery-requests.service'
import { RiderOffersController } from './rider-offers.controller'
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
  imports: [AuthModule, BusinessModule, PushModule],
  controllers: [
    RidersAuthController,
    RiderTasksController,
    RiderOffersController,
    AdminRidersController,
    AdminDeliveryController,
    AdminDeliveryRequestsController,
    BusinessDeliveriesController,
  ],
  providers: [
    RidersService,
    RiderTasksService,
    AdminRidersService,
    AdminDeliveryService,
    DeliveryRequestsService,
    DeliveryDispatchService,
    RiderGuard,
    RidersEnabledGuard,
  ],
  exports: [RidersService, RiderGuard, DeliveryDispatchService],
})
export class RidersModule {}
