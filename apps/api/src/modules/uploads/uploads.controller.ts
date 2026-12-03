import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '@prisma/client';
import { Roles, STAFF_ROLES } from '../auth/roles.decorator';
import { PresignDto } from './dto/presign.dto';
import { UploadsService } from './uploads.service';

@Controller('uploads')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...STAFF_ROLES, UserRole.PLACE_OWNER)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  /** Presigned PUT URL for one place photo (staff and place owners, images only). */
  @Post('presign')
  presign(@Body() dto: PresignDto) {
    return this.uploadsService.presignPlacePhoto(dto.contentType);
  }
}
