import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { UserRole } from '@prisma/client'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Roles } from '../auth/roles.decorator'
import { RolesGuard } from '../auth/roles.guard'
import { ChangesService } from './changes.service'
import { ChangeListQueryDto } from './dto/change.dto'

/** The place change log (M1.4). ADMIN only. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class ChangesController {
  constructor(private readonly changes: ChangesService) {}

  /** One place's history, newest first. */
  @Get('places/:id/changes')
  forPlace(@Param('id') id: string) {
    return this.changes.forPlace(id)
  }

  /** Changes across places; `?needsReview=true` is the owner phone queue. */
  @Get('changes')
  list(@Query() query: ChangeListQueryDto) {
    return this.changes.list(query)
  }

  @Post('changes/:id/revert')
  @HttpCode(200)
  revert(@Req() req: { user: JwtPayload }, @Param('id') id: string) {
    return this.changes.revert(id, req.user)
  }

  @Post('changes/:id/ack')
  @HttpCode(200)
  ack(@Req() req: { user: JwtPayload }, @Param('id') id: string) {
    return this.changes.ack(id, req.user)
  }
}
