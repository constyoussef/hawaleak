import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common'
import type { PlanChecklist, PlanItem } from '@hawaleak/types'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { CreatePlanItemDto, UpdatePlanItemDto } from './dto/plan.dto'
import { PlanService } from './plan.service'

type Req_ = { user: JwtPayload }

/** The plan checklist. Read with `usage.view` (same as the targets it shows), write with `plan.manage`: ADMIN, from the admin app. */
@Controller('platform/plan')
export class PlanController {
  constructor(private readonly plan: PlanService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('usage.view')
  list(): Promise<PlanChecklist> {
    return this.plan.list()
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('plan.manage')
  create(@Req() req: Req_, @Body() dto: CreatePlanItemDto): Promise<PlanItem> {
    return this.plan.create(req.user.sub, dto)
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('plan.manage')
  update(@Req() req: Req_, @Param('id') id: string, @Body() dto: UpdatePlanItemDto): Promise<PlanItem> {
    return this.plan.update(req.user.sub, id, dto)
  }

  @Delete(':id')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('plan.manage')
  async remove(@Param('id') id: string): Promise<{ ok: true }> {
    await this.plan.remove(id)
    return { ok: true }
  }
}
