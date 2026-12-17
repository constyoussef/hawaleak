import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { ServerResponse } from 'http'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Permission } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { AiAudienceGuard } from './ai-audience.guard'
import { AiAvailabilityInterceptor } from './ai-availability.interceptor'
import { AiEnabledGuard } from './ai-enabled.guard'
import { aiError } from './ai-error'
import { AiGatewayService } from './ai-gateway.service'
import { AiIdPipe } from './ai-id.pipe'
import { type AiReq, gatewayBase, header } from './ai-request'
import { AiRequestLogInterceptor } from './ai-request-log.interceptor'
import { relayStream } from './ai-stream'
import { AiUserThrottlerGuard } from './ai-throttler.guard'
import { ResumeQueryDto } from './dto/conversations.dto'

const CURSOR =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(\d+)$/i

/** Run routes: status, cancel, resume events. Proxies to FastAPI `/v1/runs/*`; ownership is FastAPI's (404). */
@Controller('ai/runs')
@UseGuards(AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard)
@Permission('ai.use')
@UseInterceptors(AiRequestLogInterceptor, AiAvailabilityInterceptor)
export class AiRunsController {
  constructor(private readonly gateway: AiGatewayService) {}

  @Get(':runId')
  async status(@Req() req: AiReq, @Param('runId', AiIdPipe) runId: string) {
    const r = await this.gateway.json({
      ...gatewayBase(req),
      method: 'GET',
      path: `/v1/runs/${runId}`,
    })
    return { data: r.body }
  }

  @Post(':runId/cancel')
  @UseGuards(AiUserThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(202)
  async cancel(@Req() req: AiReq, @Param('runId', AiIdPipe) runId: string) {
    const r = await this.gateway.json({
      ...gatewayBase(req),
      method: 'POST',
      path: `/v1/runs/${runId}/cancel`,
    })
    return { data: r.body }
  }

  /**
   * Re-attaches to a run's stream after a cursor: `Last-Event-ID`
   * (`<runId>:<seq>`) or `?after=<seq>`; the header wins. No cursor means
   * from the start. An expired cursor is FastAPI's 410 `AI_CURSOR_EXPIRED`.
   */
  @Get(':runId/events')
  @UseGuards(AiUserThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async events(
    @Req() req: AiReq,
    @Res() res: ServerResponse,
    @Param('runId', AiIdPipe) runId: string,
    @Query() q: ResumeQueryDto,
  ): Promise<void> {
    const lastEventId = header(req, 'last-event-id')
    if (lastEventId) {
      const m = CURSOR.exec(lastEventId)
      if (!m || m[1].toLowerCase() !== runId)
        throw aiError(
          400,
          'AI_CURSOR_INVALID',
          'Last-Event-ID does not belong to this run',
        )
    }
    const base = gatewayBase(req)
    const upstream = await this.gateway.openStream({
      ...base,
      method: 'GET',
      path: `/v1/runs/${runId}/events`,
      query: lastEventId ? undefined : { after: q.after },
      headers: { ...base.headers, 'Last-Event-ID': lastEventId },
    })
    await relayStream(upstream, res, { requestId: base.requestId })
  }
}
