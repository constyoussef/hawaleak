import {
  Controller,
  Get,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { AiAudienceGuard } from './ai-audience.guard'
import { AiAvailabilityInterceptor } from './ai-availability.interceptor'
import { AiEnabledGuard } from './ai-enabled.guard'
import { aiNotImplemented } from './ai-error'
import { AiRequestLogInterceptor } from './ai-request-log.interceptor'
import { AiUserThrottlerGuard } from './ai-throttler.guard'

/** Run routes: status, cancel, resume events. Foundation only (see AiController). */
@Controller('ai/runs')
@UseGuards(AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard)
@Permission('ai.use')
@UseInterceptors(AiRequestLogInterceptor, AiAvailabilityInterceptor)
export class AiRunsController {
  @Get(':runId')
  status(): never {
    throw aiNotImplemented()
  }

  @Post(':runId/cancel')
  @UseGuards(AiUserThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  cancel(): never {
    throw aiNotImplemented()
  }

  @Get(':runId/events')
  @UseGuards(AiUserThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  events(): never {
    throw aiNotImplemented()
  }
}
