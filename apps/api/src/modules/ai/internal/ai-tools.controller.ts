import { Controller, Post, UseGuards, UseInterceptors } from '@nestjs/common'
import { AiEnabledGuard } from '../ai-enabled.guard'
import { aiNotImplemented } from '../ai-error'
import { AiRequestLogInterceptor } from '../ai-request-log.interceptor'
import { AiTool } from './ai-tool.decorator'
import { InternalAiGuard } from './internal-ai.guard'

/**
 * Tools the AI service calls, one route per tool. The caller is a service
 * (no JwtAuthGuard, no PermissionGuard); the user is the tool token's `sub`.
 * Foundation only: the tools themselves arrive in Phase 4.
 */
@Controller('internal/ai-tools')
@UseGuards(AiEnabledGuard, InternalAiGuard)
@UseInterceptors(AiRequestLogInterceptor)
export class AiToolsController {
  @Post('places-search')
  @AiTool('places.search')
  placesSearch(): never {
    throw aiNotImplemented()
  }

  @Post('places-nearby')
  @AiTool('places.nearby')
  placesNearby(): never {
    throw aiNotImplemented()
  }

  @Post('place-details')
  @AiTool('places.details')
  placeDetails(): never {
    throw aiNotImplemented()
  }

  @Post('categories-list')
  @AiTool('categories.list')
  categoriesList(): never {
    throw aiNotImplemented()
  }

  @Post('areas-resolve')
  @AiTool('areas.resolve')
  areasResolve(): never {
    throw aiNotImplemented()
  }
}
