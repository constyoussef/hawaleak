import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DoctorsService } from './doctors.service';
import { CreateDoctorDto, DoctorListQueryDto, PracticeInputDto, UpdateDoctorDto } from './dto/doctor.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { Permission } from '../auth/permission.decorator';
import { STAFF_ROLES } from '../auth/permissions';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { staffActor } from '../changes/change-diff';

const isStaff = (user?: JwtPayload) => !!user && STAFF_ROLES.includes(user.role);

@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  /** Doctors in the pilot area; staff tokens also see notes/source. */
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  list(@Req() req: { user?: JwtPayload }, @Query() query: DoctorListQueryDto) {
    return this.doctors.list(query, isStaff(req.user));
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Req() req: { user?: JwtPayload }, @Param('id') id: string) {
    return this.doctors.findOne(id, isStaff(req.user));
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('doctors.write')
  create(@Req() req: { user: JwtPayload }, @Body() dto: CreateDoctorDto) {
    return this.doctors.create(dto, req.user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('doctors.write')
  update(@Param('id') id: string, @Body() dto: UpdateDoctorDto) {
    return this.doctors.update(id, dto);
  }

  /** Staff: mark a doctor as checked now. */
  @Post(':id/verify')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('doctors.write')
  verify(@Param('id') id: string) {
    return this.doctors.verify(id);
  }

  @Put(':id/practices/:placeId')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('doctors.write')
  upsertPractice(
    @Req() req: { user: JwtPayload },
    @Param('id') id: string,
    @Param('placeId') placeId: string,
    @Body() dto: PracticeInputDto,
  ) {
    return this.doctors.upsertPractice(id, placeId, dto, staffActor(req.user));
  }

  @Delete(':id/practices/:placeId')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('doctors.write')
  removePractice(@Req() req: { user: JwtPayload }, @Param('id') id: string, @Param('placeId') placeId: string) {
    return this.doctors.removePractice(id, placeId, staffActor(req.user));
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('doctors.delete')
  remove(@Param('id') id: string) {
    return this.doctors.remove(id);
  }
}
