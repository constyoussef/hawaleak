import { Body, Controller, Delete, HttpCode, Put, Req, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import type { JwtPayload } from '../auth/jwt-payload'
import { RegisterPushTokenDto, RemovePushTokenDto } from './dto/push-token.dto'
import { PushService } from './push.service'

/**
 * The signed-in person's device token, from any app (consumer, business,
 * delivery). No permission: it only ever touches the caller's own tokens.
 * Admin web tokens are refused.
 */
@Controller('me/push-token')
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  @Put()
  register(@Req() req: { user: JwtPayload }, @Body() dto: RegisterPushTokenDto) {
    return this.push.register(req.user, dto)
  }

  @Delete()
  @HttpCode(204)
  async remove(@Req() req: { user: JwtPayload }, @Body() dto: RemovePushTokenDto) {
    await this.push.remove(req.user, dto.token)
  }
}
