import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import { Permission } from '../auth/permission.decorator'
import { STAFF_ROLES } from '../auth/permissions'
import { PermissionGuard } from '../auth/permission.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { AreaService } from './area.service'
import { CreateAreaDto, ResolveAreaDto, UpdateAreaDto } from './dto/area.dto'

const isStaff = (user?: JwtPayload) => !!user && STAFF_ROLES.includes(user.role)

/** Legacy: the default area in the pre-M1.3 shape, for installed apps. Public. */
@Controller('area')
export class AreaController {
  constructor(private readonly areas: AreaService) {}

  @Get()
  getArea() {
    return this.areas.legacyArea()
  }
}

/** Managed areas (M1.3). */
@Controller('areas')
export class AreasController {
  constructor(private readonly areas: AreaService) {}

  /** LIVE areas with place counts per category; staff also see COLLECTING ones. */
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  list(@Req() req: { user?: JwtPayload }) {
    return this.areas.list(isStaff(req.user))
  }

  /** The LIVE area containing a point, else the nearest with its distance, else none. */
  @Get('resolve')
  resolve(@Query() q: ResolveAreaDto) {
    return this.areas.resolve(q.lat, q.lng)
  }

  @Get(':id/coverage')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('areas.manage')
  coverage(@Param('id') id: string) {
    return this.areas.coverage(id)
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('areas.manage')
  create(@Body() dto: CreateAreaDto) {
    return this.areas.create(dto)
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('areas.manage')
  update(@Param('id') id: string, @Body() dto: UpdateAreaDto) {
    return this.areas.update(id, dto)
  }
}
