import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { Permission } from '../auth/permission.decorator';
import { PresignDto } from './dto/presign.dto';
import { UploadsService } from './uploads.service';

@Controller('uploads')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('uploads.presign')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  /** Presigned PUT URL for one place photo (staff and place owners, images only). */
  @Post('presign')
  presign(@Body() dto: PresignDto) {
    return this.uploadsService.presignPlacePhoto(dto.contentType);
  }
}
