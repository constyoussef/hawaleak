import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PermissionGuard } from '../auth/permission.guard'
import { Permission } from '../auth/permission.decorator'
import type { JwtPayload } from '../auth/jwt-payload'
import { BuildingsService } from './buildings.service'
import {
  BuildingListQueryDto,
  BuildingNearbyQueryDto,
  CreateBuildingDto,
  CreateEntranceDto,
  CreateFloorDto,
  CreateUnitDto,
  UpdateBuildingDto,
  UpdateEntranceDto,
  UpdateFloorDto,
  UpdateUnitDto,
} from './dto/building.dto'

type Req_ = { user: JwtPayload }

/** Staff only (ADR-052, BL1.5). Owners and business members have no building routes. */
@Controller('buildings')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class BuildingsController {
  constructor(private readonly buildings: BuildingsService) {}

  @Get()
  @Permission('places.view_internal')
  list(@Query() query: BuildingListQueryDto) {
    return this.buildings.list(query)
  }

  /** Duplicate guard: buildings within `radiusM` (5-100, default 25), nearest first. */
  @Get('nearby')
  @Permission('places.view_internal')
  nearby(@Query() query: BuildingNearbyQueryDto) {
    return this.buildings.nearby(query)
  }

  @Get(':id')
  @Permission('places.view_internal')
  findOne(@Param('id') id: string) {
    return this.buildings.findOne(id)
  }

  /** 409 `NEARBY_BUILDINGS` with candidates unless `confirmNew: true`. */
  @Post()
  @Permission('buildings.write')
  create(@Req() req: Req_, @Body() dto: CreateBuildingDto) {
    return this.buildings.create(dto, req.user)
  }

  @Patch(':id')
  @Permission('buildings.write')
  update(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: UpdateBuildingDto,
  ) {
    return this.buildings.update(id, dto, req.user)
  }

  @Post(':id/archive')
  @HttpCode(200)
  @Permission('buildings.archive')
  archive(@Req() req: Req_, @Param('id') id: string) {
    return this.buildings.archive(id, req.user)
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Permission('buildings.archive')
  restore(@Req() req: Req_, @Param('id') id: string) {
    return this.buildings.restore(id, req.user)
  }

  @Post(':id/entrances')
  @Permission('buildings.write')
  createEntrance(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: CreateEntranceDto,
  ) {
    return this.buildings.createEntrance(id, dto, req.user)
  }

  @Patch(':id/entrances/:entranceId')
  @Permission('buildings.write')
  updateEntrance(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('entranceId') entranceId: string,
    @Body() dto: UpdateEntranceDto,
  ) {
    return this.buildings.updateEntrance(id, entranceId, dto, req.user)
  }

  @Delete(':id/entrances/:entranceId')
  @Permission('buildings.write')
  deleteEntrance(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('entranceId') entranceId: string,
  ) {
    return this.buildings.deleteEntrance(id, entranceId, req.user)
  }

  @Post(':id/floors')
  @Permission('buildings.write')
  createFloor(
    @Req() req: Req_,
    @Param('id') id: string,
    @Body() dto: CreateFloorDto,
  ) {
    return this.buildings.createFloor(id, dto, req.user)
  }

  @Patch(':id/floors/:floorId')
  @Permission('buildings.write')
  updateFloor(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('floorId') floorId: string,
    @Body() dto: UpdateFloorDto,
  ) {
    return this.buildings.updateFloor(id, floorId, dto, req.user)
  }

  @Delete(':id/floors/:floorId')
  @Permission('buildings.write')
  deleteFloor(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('floorId') floorId: string,
  ) {
    return this.buildings.deleteFloor(id, floorId, req.user)
  }

  @Post(':id/floors/:floorId/units')
  @Permission('buildings.write')
  createUnit(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('floorId') floorId: string,
    @Body() dto: CreateUnitDto,
  ) {
    return this.buildings.createUnit(id, floorId, dto, req.user)
  }

  @Patch(':id/floors/:floorId/units/:unitId')
  @Permission('buildings.write')
  updateUnit(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('floorId') floorId: string,
    @Param('unitId') unitId: string,
    @Body() dto: UpdateUnitDto,
  ) {
    return this.buildings.updateUnit(id, floorId, unitId, dto, req.user)
  }

  @Delete(':id/floors/:floorId/units/:unitId')
  @Permission('buildings.write')
  deleteUnit(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('floorId') floorId: string,
    @Param('unitId') unitId: string,
  ) {
    return this.buildings.deleteUnit(id, floorId, unitId, req.user)
  }
}
