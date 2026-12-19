import { Module } from '@nestjs/common'
import { EXPO_PUSH_CLIENT, HttpExpoPushClient } from './expo-push.client'
import { PushController } from './push.controller'
import { PushService } from './push.service'

/** Push notifications over the Expo Push Service (ADR-029); `PUSH=on` sends. */
@Module({
  controllers: [PushController],
  providers: [PushService, { provide: EXPO_PUSH_CLIENT, useFactory: () => new HttpExpoPushClient() }],
  exports: [PushService],
})
export class PushModule {}
