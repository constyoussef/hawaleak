import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { LocationTargetType } from '@prisma/client'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import {
  AcceptEvidenceDto,
  LocationQueueQueryDto,
  ReasonDto,
  ResolveDisputeDto,
} from './location.dto'
import { LocationQueryService } from './location-query.service'
import { LocationService } from './location.service'

type Req_ = { user: JwtPayload }

/** `place`, `building` or `entrance` in the path (any case). */
function parseTarget(type: string, id: string) {
  const t = type.toUpperCase()
  if (!(t in LocationTargetType))
    throw new BadRequestException('targetType must be place, building or entrance')
  return { type: t as LocationTargetType, id }
}

/** The location review queue and decisions (BL2a); admin app only. */
@Controller('platform/location')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class LocationController {
  constructor(
    private readonly location: LocationService,
    private readonly query: LocationQueryService,
  ) {}

  @Get('queue')
  @Permission('location.review')
  queue(@Query() q: LocationQueueQueryDto) {
    return this.query.queue(q)
  }

  @Get('evidence/:id')
  @Permission('location.review')
  evidence(@Req() req: Req_, @Param('id') id: string) {
    return this.query.get(id, req.user.sub)
  }

  @Post('evidence/:id/accept')
  @HttpCode(200)
  @Permission('location.review')
  accept(@Req() req: Req_, @Param('id') id: string, @Body() dto: AcceptEvidenceDto) {
    return this.location.accept(id, dto, req.user)
  }

  @Post('evidence/:id/reject')
  @HttpCode(200)
  @Permission('location.review')
  reject(@Req() req: Req_, @Param('id') id: string, @Body() dto: ReasonDto) {
    return this.location.reject(id, dto.reason, req.user)
  }

  @Post(':targetType/:id/dispute')
  @HttpCode(200)
  @Permission('location.review')
  dispute(
    @Req() req: Req_,
    @Param('targetType') targetType: string,
    @Param('id') id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.location.markDisputed(parseTarget(targetType, id), dto.reason, req.user)
  }

  @Post(':targetType/:id/resolve')
  @HttpCode(200)
  @Permission('location.review')
  resolve(
    @Req() req: Req_,
    @Param('targetType') targetType: string,
    @Param('id') id: string,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.location.resolveDispute(
      parseTarget(targetType, id),
      { reason: dto.reason, verify: dto.verify },
      req.user,
    )
  }
}

/** A place's location history tab in the admin (BL2a). */
@Controller('places')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PlaceLocationHistoryController {
  constructor(private readonly query: LocationQueryService) {}

  @Get(':id/location-history')
  @Permission('location.review')
  history(@Param('id') id: string) {
    return this.query.placeHistory(id)
  }
}
