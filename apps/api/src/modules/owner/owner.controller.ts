import { Body, Controller, Get, Param, Patch, Put, Req, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PracticeInputDto } from '../doctors/dto/doctor.dto';
import { SetHoursDto } from '../places/dto/hours.dto';
import { OwnerUpdatePlaceDto, StatusOverrideDto } from './dto/owner.dto';
import { OwnerService } from './owner.service';
import { LegacyClient } from '../../common/client-supports';

type Req_ = { user: JwtPayload };

/** Place-owner mode. Every :id route 404s unless the place belongs to the caller. */
@Controller('owner')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACE_OWNER)
export class OwnerController {
  constructor(private readonly owner: OwnerService) {}

  @Get('places')
  list(@Req() req: Req_, @LegacyClient() legacyOnly?: boolean) {
    return this.owner.list(req.user.sub, legacyOnly);
  }

  @Get('places/:id')
  findOne(@Req() req: Req_, @Param('id') id: string) {
    return this.owner.findOne(id, req.user.sub);
  }

  @Patch('places/:id')
  update(@Req() req: Req_, @Param('id') id: string, @Body() dto: OwnerUpdatePlaceDto) {
    return this.owner.update(id, req.user.sub, dto);
  }

  @Put('places/:id/hours')
  setHours(@Req() req: Req_, @Param('id') id: string, @Body() dto: SetHoursDto) {
    return this.owner.setHours(id, req.user.sub, dto);
  }

  @Put('places/:id/status')
  setStatus(@Req() req: Req_, @Param('id') id: string, @Body() dto: StatusOverrideDto) {
    return this.owner.setStatus(id, req.user.sub, dto);
  }

  @Put('places/:id/doctors/:doctorId')
  setPractice(
    @Req() req: Req_,
    @Param('id') id: string,
    @Param('doctorId') doctorId: string,
    @Body() dto: PracticeInputDto,
  ) {
    return this.owner.setPractice(id, doctorId, req.user.sub, dto);
  }
}
