import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  HttpCode,
  UseGuards,
  BadRequestException,
} from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { PlacesService } from './places.service'
import { PlacesDiscoveryService } from './places-discovery.service'
import { PlacesQaService } from './places-qa.service'
import { PlacesEngagementService } from './places-engagement.service'
import type { AttributeFilters } from './place-category.service'
import { ClientSupports, LegacyClient } from '../../common/client-supports'
import { CreatePlaceDto } from './dto/create-place.dto'
import { UpdatePlaceDto } from './dto/update-place.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PermissionGuard } from '../auth/permission.guard'
import { Permission } from '../auth/permission.decorator'
import { STAFF_ROLES } from '../auth/permissions'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { SetHoursDto } from './dto/hours.dto'
import {
  BrowseQueryDto,
  InBoundsQueryDto,
  NearbyQueryDto,
  QaQueryDto,
  ReelsQueryDto,
  ToggleDto,
  TrendingQueryDto,
} from './dto/public-query.dto'
import { staffActor } from '../changes/change-diff'

/**
 * Like and save are public (no account yet), so they opt in to the throttler
 * (registered app-wide but not applied globally): 30 a minute per IP. A tap
 * is one request, so this only stops a script, even behind a shared carrier IP.
 */
export const ENGAGEMENT_LIMIT = { default: { limit: 30, ttl: 60_000 } }

const isStaff = (user?: JwtPayload) => !!user && STAFF_ROLES.includes(user.role)

/**
 * `attr.<key>=<value>` pairs from the raw query (the DTO whitelist drops
 * them). Repeated keys or non-string values are rejected.
 */
export function attributeFilters(
  query: Record<string, unknown>,
): AttributeFilters {
  const out: AttributeFilters = {}
  for (const [name, value] of Object.entries(query)) {
    if (!name.startsWith('attr.')) continue
    const key = name.slice('attr.'.length)
    if (
      !/^[a-z][a-zA-Z0-9]{0,39}$/.test(key) ||
      typeof value !== 'string' ||
      value.length > 40
    ) {
      throw new BadRequestException(`Invalid filter "${name}"`)
    }
    out[key] = value
  }
  return out
}

@Controller('places')
export class PlacesController {
  constructor(
    private readonly placesService: PlacesService,
    private readonly discovery: PlacesDiscoveryService,
    private readonly qa: PlacesQaService,
    private readonly engagement: PlacesEngagementService,
  ) {}

  /** Admin list (full records for staff); anonymous callers get public fields. */
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findAll(
    @Req() req: { user?: JwtPayload },
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @LegacyClient() legacyOnly?: boolean,
    @Query('area') area?: string,
  ) {
    const staff = isStaff(req.user)
    return this.placesService.findAll(
      page ? Math.max(1, parseInt(page, 10) || 1) : 1,
      pageSize ? Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20)) : 20,
      type,
      staff ? status : undefined, // entry status is internal
      search,
      staff,
      category,
      legacyOnly,
      area,
    )
  }

  /** Staff field tool: places I collected recently (default: last 7 days). */
  @Get('mine')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.view_internal')
  findMine(
    @Req() req: { user: JwtPayload },
    @Query('since') since?: string,
    @LegacyClient() legacyOnly?: boolean,
  ) {
    const date = since ? new Date(since) : undefined
    return this.placesService.findMine(
      req.user.sub,
      date && !isNaN(date.getTime()) ? date : undefined,
      legacyOnly,
    )
  }

  /** Public: LIVE areas only. Staff (the quick add's duplicate check) see every area. */
  @Get('nearby')
  @UseGuards(OptionalJwtAuthGuard)
  findNearby(
    @Req() req: { user?: JwtPayload },
    @Query() query: NearbyQueryDto,
    @LegacyClient() legacyOnly?: boolean,
  ) {
    return this.discovery.findNearby(query, legacyOnly, isStaff(req.user))
  }

  /**
   * Places inside a map rectangle (BL1.3), for the map tab. Visibility as
   * nearby: LIVE areas only for the public, every area for staff. Declared
   * before `:id`.
   */
  @Get('in-bounds')
  @UseGuards(OptionalJwtAuthGuard)
  findInBounds(
    @Req() req: { user?: JwtPayload },
    @Query() query: InBoundsQueryDto,
    @LegacyClient() legacyOnly?: boolean,
  ) {
    return this.discovery.findInBounds(query, legacyOnly, isStaff(req.user))
  }

  @Get('trending')
  findTrending(
    @Query() query: TrendingQueryDto,
    @LegacyClient() legacyOnly?: boolean,
  ) {
    return this.discovery.findTrending(query, legacyOnly)
  }

  @Get('reels')
  getReels(
    @Query() query: ReelsQueryDto,
    @LegacyClient() legacyOnly?: boolean,
  ) {
    return this.discovery.getReelsFeed(query, legacyOnly)
  }

  /** Category list: open first, then nearest (inside the area) or best rated. */
  @Get('browse')
  @UseGuards(OptionalJwtAuthGuard)
  browse(
    @Query() query: BrowseQueryDto,
    @Req() req: { query: Record<string, unknown>; user?: JwtPayload },
    @LegacyClient() legacyOnly?: boolean,
  ) {
    return this.discovery.browse(
      query,
      attributeFilters(req.query),
      legacyOnly,
      isStaff(req.user),
    )
  }

  /** Staff: counts of data-quality problems. */
  @Get('qa/summary')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.view_internal')
  getQaSummary() {
    return this.qa.getSummary()
  }

  /** Staff: places with one data-quality problem, oldest update first. */
  @Get('qa')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.view_internal')
  getQaList(@Query() query: QaQueryDto) {
    return this.qa.getList(query)
  }

  @Get('stats')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.view_internal')
  getStats() {
    return this.placesService.getStats()
  }

  /** Like (`on: true`) or undo (`on: false`). Public until mobile auth exists. */
  @Post(':id/like')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(ENGAGEMENT_LIMIT)
  setLiked(@Param('id') id: string, @Body() body: ToggleDto) {
    return this.engagement.setLiked(id, body.on)
  }

  /** Save (`on: true`) or undo (`on: false`). Public until mobile auth exists. */
  @Post(':id/save')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(ENGAGEMENT_LIMIT)
  setSaved(@Param('id') id: string, @Body() body: ToggleDto) {
    return this.engagement.setSaved(id, body.on)
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Req() req: { user?: JwtPayload }, @Param('id') id: string) {
    return this.placesService.findOne(id, isStaff(req.user))
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.write')
  create(
    @Req() req: { user: JwtPayload },
    @Body() createPlaceDto: CreatePlaceDto,
    @ClientSupports('place-duplicates') duplicateAware: boolean,
  ) {
    return this.placesService.create(createPlaceDto, req.user, { duplicateAware })
  }

  /** Staff: mark a place as checked now. */
  @Post(':id/verify')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.write')
  verify(@Req() req: { user: JwtPayload }, @Param('id') id: string) {
    return this.placesService.verify(id, staffActor(req.user))
  }

  /** Replace the structured opening hours (weekly + exceptions). */
  @Put(':id/hours')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.write')
  setHours(
    @Req() req: { user: JwtPayload },
    @Param('id') id: string,
    @Body() dto: SetHoursDto,
  ) {
    return this.placesService.setHours(id, dto, staffActor(req.user))
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.write')
  update(
    @Req() req: { user: JwtPayload },
    @Param('id') id: string,
    @Body() updatePlaceDto: UpdatePlaceDto,
  ) {
    return this.placesService.update(id, updatePlaceDto, staffActor(req.user))
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('places.delete')
  remove(@Param('id') id: string) {
    return this.placesService.remove(id)
  }
}
