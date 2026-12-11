import { Body, Controller, Get, HttpCode, Post, Query, Req, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { UserRole } from '@prisma/client'
import type { UsageSummary } from '@hawaleak/types'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { STAFF_ROLES } from '../auth/permissions'
import { UsageEventsDto, UsageSearchDto, UsageSummaryQueryDto } from './dto/usage.dto'
import { UsageSummaryService } from './usage-summary.service'
import { UsageService } from './usage.service'

/**
 * Rate limits per client IP. The app-wide 60/min is registered but not
 * applied globally (only routes that opt in use it), so these routes opt in
 * with their own numbers. Many phones share one mobile-carrier IP (CGNAT),
 * so both are loose enough for a town behind one IP and only stop a script:
 * - events: 120 requests a minute per IP, each up to 50 events (one phone
 *   sends a batch every few seconds at most, when the user is busy);
 * - searches: 120 a minute per IP (one per search; typing is debounced by
 *   the app).
 */
export const USAGE_EVENTS_LIMIT = { default: { limit: 120, ttl: 60_000 } }
export const USAGE_SEARCH_LIMIT = { default: { limit: 120, ttl: 60_000 } }

/** Staff and place owners are not counted (ADR-049), so field work doesn't inflate the numbers. */
const NOT_COUNTED: UserRole[] = [...STAFF_ROLES, UserRole.PLACE_OWNER]
const isCounted = (user?: JwtPayload) => !user || !NOT_COUNTED.includes(user.role)

/**
 * Usage analytics (ADR-018, ADR-049). The two write routes are public, answer
 * 204 with no body whatever they stored, and take the optional JWT only to
 * recognise staff and owners. Nothing here logs a body, header or the IP.
 */
@Controller('usage')
export class UsageController {
  constructor(
    private readonly usage: UsageService,
    private readonly summary: UsageSummaryService,
  ) {}

  @Post('events')
  @HttpCode(204)
  @UseGuards(ThrottlerGuard, OptionalJwtAuthGuard)
  @Throttle(USAGE_EVENTS_LIMIT)
  async events(@Body() dto: UsageEventsDto, @Req() req: { user?: JwtPayload }): Promise<void> {
    if (!isCounted(req.user)) return
    await this.usage.recordEvents(dto.installId, dto.events)
  }

  @Post('searches')
  @HttpCode(204)
  @UseGuards(ThrottlerGuard, OptionalJwtAuthGuard)
  @Throttle(USAGE_SEARCH_LIMIT)
  async searches(@Body() dto: UsageSearchDto, @Req() req: { user?: JwtPayload }): Promise<void> {
    if (!isCounted(req.user)) return
    // Only these three fields go on: the DTO has no install ID, so none can be stored.
    await this.usage.recordSearch({ query: dto.query, resultCount: dto.resultCount, areaId: dto.areaId })
  }

  /** Totals for the admin panel; never an install ID, terms searched fewer than 3 times hidden. */
  @Get('summary')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('usage.view')
  getSummary(@Query() q: UsageSummaryQueryDto): Promise<UsageSummary> {
    return this.summary.summary(q)
  }
}
