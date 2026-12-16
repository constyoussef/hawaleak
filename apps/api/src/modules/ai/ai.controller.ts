import {
  Controller,
  Delete,
  Get,
  Patch,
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

/**
 * Conversation routes. Phase 1 is the foundation only: every route passes
 * the flag, sign-in, permission, audience and availability checks, then
 * answers 501 `AI_NOT_IMPLEMENTED`. The proxy to the AI service is Phase 3+.
 */
@Controller('ai/conversations')
@UseGuards(AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard)
@Permission('ai.use')
@UseInterceptors(AiRequestLogInterceptor, AiAvailabilityInterceptor)
export class AiController {
  @Post()
  create(): never {
    throw aiNotImplemented()
  }

  @Get()
  list(): never {
    throw aiNotImplemented()
  }

  @Get(':conversationId')
  get(): never {
    throw aiNotImplemented()
  }

  @Patch(':conversationId')
  update(): never {
    throw aiNotImplemented()
  }

  @Delete(':conversationId')
  remove(): never {
    throw aiNotImplemented()
  }

  @Delete()
  removeAll(): never {
    throw aiNotImplemented()
  }

  @Post(':conversationId/messages')
  @UseGuards(AiUserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  sendMessage(): never {
    throw aiNotImplemented()
  }
}
