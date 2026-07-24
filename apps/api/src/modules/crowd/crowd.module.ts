import { Module } from '@nestjs/common';
import { CrowdService } from './crowd.service';
import { CrowdController } from './crowd.controller';

@Module({
  controllers: [CrowdController],
  providers: [CrowdService],
  exports: [CrowdService],
})
export class CrowdModule {}
