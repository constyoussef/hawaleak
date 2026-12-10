import {
  Controller,
  Get,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common'
import { UserRole } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Roles } from '../auth/roles.decorator'
import { RolesGuard } from '../auth/roles.guard'

/** Liveness + DB check for the hosting platform's health probe. */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`
      return { status: 'ok' }
    } catch {
      throw new ServiceUnavailableException({ status: 'db_unreachable' })
    }
  }

  /**
   * A deliberate unexpected error (500), to check Sentry end to end
   * (M1.5 acceptance). The message carries a fake phone number: in Sentry
   * it must show as "[phone]".
   */
  @Post('sentry-test')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  sentryTest(): never {
    throw new Error('Sentry test error (phone 01000000000 must be scrubbed)')
  }
}
