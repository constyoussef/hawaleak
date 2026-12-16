import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import type { Response } from 'express'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { DeliveryRequestsService } from './delivery-requests.service'
import {
  AdminDeliveryAssignDto,
  AdminDeliveryCreateDto,
  AdminDeliveryListQueryDto,
  AdminDeliveryOfferDto,
  DeliveryReasonDto,
  IDEMPOTENCY_KEY_PATTERN,
} from './dto/delivery-requests.dto'
import { RidersEnabledGuard } from './riders-enabled.guard'

type Req_ = { user: JwtPayload }

/** An optional `Idempotency-Key`: a malformed one is ignored rather than trusted. */
const keyOf = (k: string | undefined) => (k && IDEMPOTENCY_KEY_PATTERN.test(k) ? k : undefined)

/**
 * Staff dispatch of delivery requests (delivery-plan 10.3, ADR-056): ADMIN
 * with an admin-app token. `delivery.dispatch` for everything but cancel,
 * which is `delivery.cancel`. Behind the `RIDERS` flag (404 while off).
 */
@Controller('platform/delivery/requests')
@UseGuards(RidersEnabledGuard, JwtAuthGuard, PermissionGuard)
@Permission('delivery.dispatch')
export class AdminDeliveryRequestsController {
  constructor(
    private readonly requests: DeliveryRequestsService,
    private readonly dispatch: DeliveryDispatchService,
  ) {}

  @Get()
  list(@Query() q: AdminDeliveryListQueryDto) {
    return this.requests.listForAdmin(q)
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.requests.getForAdmin(id)
  }

  @Post()
  async create(
    @Req() req: Req_,
    @Headers('idempotency-key') key: string | undefined,
    @Body() dto: AdminDeliveryCreateDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.requests.createForAdmin(req.user.sub, dto, keyOf(key))
    res.status(out.created ? 201 : 200)
    return { data: out.data }
  }

  @Post(':id/offer')
  @HttpCode(200)
  async offer(@Req() req: Req_, @Param('id') id: string, @Headers('idempotency-key') key: string | undefined, @Body() dto: AdminDeliveryOfferDto) {
    await this.dispatch.offer(req.user.sub, id, dto.riderId, keyOf(key))
    return this.requests.getForAdmin(id)
  }

  @Post(':id/assign')
  @HttpCode(200)
  async assign(@Req() req: Req_, @Param('id') id: string, @Headers('idempotency-key') key: string | undefined, @Body() dto: AdminDeliveryAssignDto) {
    await this.dispatch.assignOverride(req.user.sub, id, dto.riderId, dto.reason, keyOf(key))
    return this.requests.getForAdmin(id)
  }

  @Post(':id/unassign')
  @HttpCode(200)
  async unassign(@Req() req: Req_, @Param('id') id: string, @Headers('idempotency-key') key: string | undefined, @Body() dto: DeliveryReasonDto) {
    await this.dispatch.unassign(req.user.sub, id, dto.reason, keyOf(key))
    return this.requests.getForAdmin(id)
  }

  @Post(':id/reassign')
  @HttpCode(200)
  async reassign(@Req() req: Req_, @Param('id') id: string, @Headers('idempotency-key') key: string | undefined, @Body() dto: AdminDeliveryAssignDto) {
    await this.dispatch.reassign(req.user.sub, id, dto.riderId, dto.reason, keyOf(key))
    return this.requests.getForAdmin(id)
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Permission('delivery.cancel')
  cancel(@Req() req: Req_, @Param('id') id: string, @Headers('idempotency-key') key: string | undefined, @Body() dto: DeliveryReasonDto) {
    return this.requests.cancelForAdmin(req.user.sub, id, dto.reason, keyOf(key))
  }
}
