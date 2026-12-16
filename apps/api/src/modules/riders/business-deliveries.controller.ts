import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import type { Response } from 'express'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { deliveryError } from './delivery-core'
import { DeliveryRequestsService } from './delivery-requests.service'
import {
  BusinessDeliveryCreateDto,
  BusinessDeliveryListQueryDto,
  DeliveryQuoteQueryDto,
  DeliveryReasonDto,
  IDEMPOTENCY_KEY_PATTERN,
} from './dto/delivery-requests.dto'
import { RidersEnabledGuard } from './riders-enabled.guard'

type Req_ = { user: JwtPayload }

/** A shop makes at most this many requests a minute per client. */
const CREATE_LIMIT = { default: { limit: 30, ttl: 60_000 } }

/**
 * A shop's delivery requests (delivery-plan 10.1, ADR-056), for the business
 * audience. Every route 404s unless the caller's active membership allows
 * it on that branch (BusinessAccess), and the whole controller is behind
 * the `RIDERS` flag (404 while off).
 */
@Controller('businesses/:businessId/deliveries')
@UseGuards(RidersEnabledGuard, JwtAuthGuard, PermissionGuard)
@Permission('business.access')
export class BusinessDeliveriesController {
  constructor(private readonly requests: DeliveryRequestsService) {}

  @Get('quote')
  quote(@Req() req: Req_, @Param('businessId') businessId: string, @Query() q: DeliveryQuoteQueryDto) {
    return this.requests.quote(req.user.sub, businessId, q)
  }

  @Post()
  @UseGuards(ThrottlerGuard)
  @Throttle(CREATE_LIMIT)
  async create(
    @Req() req: Req_,
    @Param('businessId') businessId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() dto: BusinessDeliveryCreateDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!key || !IDEMPOTENCY_KEY_PATTERN.test(key)) {
      throw deliveryError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header (8 to 128 letters, digits, - _ . :)')
    }
    const out = await this.requests.createForBusiness(req.user.sub, businessId, key, dto)
    // The same key and body again is the first response, with 200.
    res.status(out.created ? 201 : 200)
    return { data: out.data }
  }

  @Get()
  list(@Req() req: Req_, @Param('businessId') businessId: string, @Query() q: BusinessDeliveryListQueryDto) {
    return this.requests.listForBusiness(req.user.sub, businessId, q)
  }

  @Get(':id')
  get(@Req() req: Req_, @Param('businessId') businessId: string, @Param('id') id: string) {
    return this.requests.getForBusiness(req.user.sub, businessId, id)
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @Req() req: Req_,
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() dto: DeliveryReasonDto,
  ) {
    return this.requests.cancelForBusiness(req.user.sub, businessId, id, dto.reason, key && IDEMPOTENCY_KEY_PATTERN.test(key) ? key : undefined)
  }
}
