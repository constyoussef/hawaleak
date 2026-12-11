import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { PlatformTransfersService } from './platform-transfers.service'
import {
  CreateTransferDto,
  DecideTransferDto,
  PlatformCreateTransferDto,
  ReasonDto,
  TransferListQueryDto,
} from './transfers.dto'
import { TransfersService } from './transfers.service'

type Req_ = { user: JwtPayload }

/**
 * The Owner's transfer routes (P2.9). `business.access` gets the caller in;
 * the business permission `ownership.transfer` (Owner only) is checked per
 * business, and a refusal is a 404 like the other business routes.
 */
@Controller('businesses/:id/transfer')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('business.access')
export class BusinessTransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @Post()
  create(@Req() req: Req_, @Param('id') id: string, @Body() dto: CreateTransferDto) {
    return this.transfers.create(req.user.sub, id, dto)
  }

  @Post(':transferId/cancel')
  @HttpCode(200)
  cancel(@Req() req: Req_, @Param('id') id: string, @Param('transferId') transferId: string) {
    return this.transfers.cancel(req.user.sub, id, transferId)
  }

  @Post(':transferId/object')
  @HttpCode(200)
  object(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('transferId') transferId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.transfers.objectAsOwner(req.user.sub, id, transferId, dto.reason)
  }
}

/** The recipient's (and the Owner's) view of their own transfers; any app account, not staff. */
@Controller('me/transfers')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('transfers.respond')
export class MeTransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @Get()
  mine(@Req() req: Req_) {
    return this.transfers.mine(req.user.sub)
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@Req() req: Req_, @Param('id') id: string) {
    return this.transfers.accept(req.user.sub, id)
  }

  @Post(':id/object')
  @HttpCode(200)
  object(@Req() req: Req_, @Param('id') id: string, @Body() dto: ReasonDto) {
    return this.transfers.objectAsParty(req.user.sub, id, dto.reason)
  }
}

/** Platform decisions on transfers (P2.9); admin app only. */
@Controller('platform/transfers')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('transfers.decide')
export class PlatformTransfersController {
  constructor(private readonly transfers: PlatformTransfersService) {}

  @Get()
  list(@Query() q: TransferListQueryDto) {
    return this.transfers.list(q)
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.transfers.get(id)
  }

  @Post()
  create(@Req() req: Req_, @Body() dto: PlatformCreateTransferDto) {
    return this.transfers.create(req.user.sub, dto)
  }

  @Post(':id/decide')
  @HttpCode(200)
  decide(@Req() req: Req_, @Param('id') id: string, @Body() dto: DecideTransferDto) {
    return this.transfers.decide(id, req.user.sub, dto)
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Req() req: Req_, @Param('id') id: string, @Body() dto: ReasonDto) {
    return this.transfers.cancel(id, req.user.sub, dto.reason)
  }
}
