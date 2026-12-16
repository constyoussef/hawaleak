import { Body, Controller, HttpCode, Post, UseFilters, UseGuards, UseInterceptors } from '@nestjs/common'
import { AiEnabledGuard } from '../ai-enabled.guard'
import { AiRequestLogInterceptor } from '../ai-request-log.interceptor'
import { AiCallerParam, AiTool, type AiCaller } from './ai-tool.decorator'
import { AiToolsExceptionFilter } from './ai-tools.exception.filter'
import { AiToolsService } from './ai-tools.service'
import {
  AreasResolveToolDto,
  type Input,
  CategoriesListToolDto,
  PlaceDetailsToolDto,
  PlacesNearbyToolDto,
  PlacesSearchToolDto,
} from './dto/tool.dto'
import { InternalAiGuard } from './internal-ai.guard'
import { ToolValidationPipe } from './tool-validation.pipe'

/**
 * Tools the AI service calls, one route per tool. The caller is a service
 * (no JwtAuthGuard, no PermissionGuard); the user is the tool token's `sub`.
 * Success is 200 `{ data }`. `catalog.search` is absent until BL4c ships.
 */
@Controller('internal/ai-tools')
@UseGuards(AiEnabledGuard, InternalAiGuard)
@UseInterceptors(AiRequestLogInterceptor)
@UseFilters(AiToolsExceptionFilter)
export class AiToolsController {
  constructor(private readonly tools: AiToolsService) {}

  @Post('places-search')
  @HttpCode(200)
  @AiTool('places.search')
  async placesSearch(@Body(new ToolValidationPipe(PlacesSearchToolDto)) dto: Input<PlacesSearchToolDto>, @AiCallerParam() c: AiCaller) {
    return { data: await this.tools.placesSearch(dto, c) }
  }

  @Post('places-nearby')
  @HttpCode(200)
  @AiTool('places.nearby')
  async placesNearby(@Body(new ToolValidationPipe(PlacesNearbyToolDto)) dto: Input<PlacesNearbyToolDto>, @AiCallerParam() c: AiCaller) {
    return { data: await this.tools.placesNearby(dto, c) }
  }

  @Post('place-details')
  @HttpCode(200)
  @AiTool('places.details')
  async placeDetails(@Body(new ToolValidationPipe(PlaceDetailsToolDto)) dto: Input<PlaceDetailsToolDto>, @AiCallerParam() c: AiCaller) {
    return { data: await this.tools.placeDetails(dto, c) }
  }

  @Post('categories-list')
  @HttpCode(200)
  @AiTool('categories.list')
  async categoriesList(@Body(new ToolValidationPipe(CategoriesListToolDto)) dto: Input<CategoriesListToolDto>, @AiCallerParam() c: AiCaller) {
    return { data: await this.tools.categoriesList(dto, c) }
  }

  @Post('areas-resolve')
  @HttpCode(200)
  @AiTool('areas.resolve')
  async areasResolve(@Body(new ToolValidationPipe(AreasResolveToolDto)) dto: Input<AreasResolveToolDto>, @AiCallerParam() c: AiCaller) {
    return { data: await this.tools.areasResolve(dto, c) }
  }
}
