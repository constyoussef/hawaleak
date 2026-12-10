import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { PrismaService } from '../../../prisma.service'
import { MfaCodeDto } from '../dto/mfa.dto'
import { JwtAuthGuard } from '../jwt-auth.guard'
import type { JwtPayload } from '../jwt-payload'
import { Permission } from '../permission.decorator'
import { PermissionGuard } from '../permission.guard'
import { MfaService } from './mfa.service'

/** Code guesses per client IP; the per-account lock is in MfaService. */
export const MFA_CODE_LIMIT = { default: { limit: 5, ttl: 60_000 } }

type Req = { user: JwtPayload }

/** The signed-in admin's own two-step sign-in (admin settings, P1.6). */
@Controller('auth/mfa')
@UseGuards(JwtAuthGuard, PermissionGuard)
@Permission('account.mfa')
export class MfaController {
  constructor(
    private readonly mfa: MfaService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  async status(@Req() req: Req) {
    return { data: await this.mfa.status(req.user.sub) }
  }

  @Post('setup')
  @HttpCode(200)
  async setup(@Req() req: Req) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: req.user.sub }, select: { id: true, email: true } })
    return { data: await this.mfa.setup(user) }
  }

  @Post('enable')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(MFA_CODE_LIMIT)
  async enable(@Req() req: Req, @Body() dto: MfaCodeDto) {
    return { data: await this.mfa.enable(req.user.sub, dto.code, { sessionId: req.user.sid }) }
  }

  @Post('backup-codes')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(MFA_CODE_LIMIT)
  async backupCodes(@Req() req: Req, @Body() dto: MfaCodeDto) {
    return { data: await this.mfa.regenerateBackupCodes(req.user.sub, dto.code) }
  }

  /** Answers with the new status. */
  @Post('disable')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle(MFA_CODE_LIMIT)
  async disable(@Req() req: Req, @Body() dto: MfaCodeDto) {
    await this.mfa.disable(req.user.sub, dto.code)
    return { data: await this.mfa.status(req.user.sub) }
  }
}
