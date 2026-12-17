import {
  Controller,
  Get,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common'
import { PrismaService } from '../../prisma.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { onlineClaimsEnabled } from '../claims/online-claims.guard'
import { aiEnabled } from '../ai/ai-enabled.guard'
import { ridersEnabled } from '../riders/riders-enabled.guard'

/**
 * Liveness + DB check for the hosting platform's health probe. It also says
 * whether online claims (P2.8) and the rider routes (P7.0) are on, and the AI assistant flag (reported only; the AI service is never probed here), so the apps can hide their entry points
 * without probing a 404: the version gate never blocks this route.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`
      return { status: 'ok', onlineClaims: onlineClaimsEnabled(), riders: ridersEnabled(), ai: aiEnabled() }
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
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('ops.sentry_test')
  sentryTest(): never {
    throw new Error('Sentry test error (phone 01000000000 must be scrubbed)')
  }
}
