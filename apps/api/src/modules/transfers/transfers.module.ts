import { Module } from '@nestjs/common'
import { BusinessModule } from '../business/business.module'
import { PlatformTransfersService } from './platform-transfers.service'
import {
  BusinessTransfersController,
  MeTransfersController,
  PlatformTransfersController,
} from './transfers.controller'
import { TransfersService } from './transfers.service'

/** Ownership transfers with a cooling-off (P2.9). */
@Module({
  imports: [BusinessModule],
  controllers: [BusinessTransfersController, MeTransfersController, PlatformTransfersController],
  providers: [TransfersService, PlatformTransfersService],
})
export class TransfersModule {}
