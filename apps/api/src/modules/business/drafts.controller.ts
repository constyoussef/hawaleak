import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { OnlineClaimsGuard } from '../claims/online-claims.guard'
import { CreateDraftDto, DuplicatesQueryDto, SubmitDraftDto } from './dto/draft.dto'
import { DraftsService } from './drafts.service'

/**
 * Owner-created drafts (P2.6). Behind `ONLINE_CLAIMS` like the P2.5 claim
 * routes: the flag guard is first, so while it is off every caller gets 404.
 *
 * Must be listed before BusinessesController in BusinessModule: its
 * `GET businesses/:id` would otherwise capture `GET businesses/duplicates`.
 */
@Controller('businesses')
@UseGuards(OnlineClaimsGuard, JwtAuthGuard, PermissionGuard)
@Permission('business.create_draft')
export class DraftsController {
  constructor(private readonly drafts: DraftsService) {}

  @Get('duplicates')
  duplicates(@Query() q: DuplicatesQueryDto) {
    return this.drafts.duplicates(q)
  }

  @Post()
  create(@Req() req: { user: JwtPayload }, @Body() dto: CreateDraftDto) {
    return this.drafts.create(req.user.sub, dto)
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@Req() req: { user: JwtPayload }, @Param('id') id: string, @Body() dto: SubmitDraftDto) {
    return this.drafts.submit(req.user.sub, id, dto)
  }
}
