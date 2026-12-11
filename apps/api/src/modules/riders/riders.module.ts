import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { RiderGuard } from './rider.guard'
import { RidersAuthController } from './riders.controller'
import { RidersEnabledGuard } from './riders-enabled.guard'
import { RidersService } from './riders.service'

@Module({
  imports: [AuthModule],
  controllers: [RidersAuthController],
  providers: [RidersService, RiderGuard, RidersEnabledGuard],
  exports: [RidersService, RiderGuard],
})
export class RidersModule {}
