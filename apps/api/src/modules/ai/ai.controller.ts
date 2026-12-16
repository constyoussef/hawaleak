import {
  BadRequestException,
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
import { AiToolTokenService, toolTokenTtlS } from './internal/tool-token'
import {
  ConversationHistoryQueryDto,
  ListConversationsQueryDto,
  UpdateConversationDto,
} from './dto/conversations.dto'
import { SendMessageDto, parseLocation } from './dto/send-message.dto'
import { uuidv7 } from './uuid7'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PART_VERSIONS = ['X-AI-Part-Versions']

/**
 * Conversation routes: thin proxies to FastAPI `/v1/*` (nestjs-api-specification.md
 * section 5). NestJS holds no conversation data and checks no ownership:
 * FastAPI scopes every query by the assertion `sub` and answers 404 for a
 * row that is not the caller's.
 */
@Controller('ai/conversations')
@UseGuards(AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard)
@Permission('ai.use')
@UseInterceptors(AiRequestLogInterceptor, AiAvailabilityInterceptor)
export class AiController {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly toolTokens: AiToolTokenService,
  ) {}

  @Post()
  async create(@Req() req: AiReq) {
    const r = await this.gateway.json({
      ...gatewayBase(req),
      method: 'POST',
      path: '/v1/conversations',
      body: {},
    })
    return { data: r.body }
  }

  @Get()
  async list(@Req() req: AiReq, @Query() q: ListConversationsQueryDto) {
    const r = await this.gateway.json({
      ...gatewayBase(req),
      method: 'GET',
      path: '/v1/conversations',
      query: { cursor: q.cursor, limit: q.limit, status: q.status },
    })
    const page = r.body as { items?: unknown[]; nextCursor?: string | null }
    return { data: page.items ?? [], nextCursor: page.nextCursor ?? null }
  }

  @Get(':conversationId')
  async get(
    @Req() req: AiReq,
    @Param('conversationId', AiIdPipe) id: string,
    @Query() q: ConversationHistoryQueryDto,
  ) {
    const r = await this.gateway.json({
      ...gatewayBase(req, undefined, PART_VERSIONS),
      method: 'GET',
      path: `/v1/conversations/${id}`,
      query: { beforeMessageId: q.beforeMessageId, limit: q.limit },
    })
    return { data: r.body }
  }

  @Patch(':conversationId')
  async update(
    @Req() req: AiReq,
    @Param('conversationId', AiIdPipe) id: string,
    @Body() dto: UpdateConversationDto,
  ) {
    if (dto.title === undefined && dto.status === undefined)
      throw new BadRequestException('Send a title, a status, or both')
    const body: Record<string, string> = {}
    if (dto.title !== undefined) body.title = dto.title
    if (dto.status !== undefined) body.status = dto.status
    const r = await this.gateway.json({
      ...gatewayBase(req),
      method: 'PATCH',
      path: `/v1/conversations/${id}`,
      body,
    })
    return { data: r.body }
  }

  @Delete(':conversationId')
  @HttpCode(204)
  async remove(
    @Req() req: AiReq,
    @Param('conversationId', AiIdPipe) id: string,
  ): Promise<void> {
    await this.gateway.json({
      ...gatewayBase(req),
      method: 'DELETE',
      path: `/v1/conversations/${id}`,
    })
  }

  /** Same FastAPI route as account deletion, with `userId = req.user.sub`. */
  @Delete()
  @HttpCode(204)
  async removeAll(@Req() req: AiReq): Promise<void> {
    await this.gateway.json(
      {
        ...gatewayBase(req),
        method: 'DELETE',
        path: `/v1/users/${encodeURIComponent(req.user.sub)}/data`,
      },
      15_000,
    )
  }

  /**
   * Sends a message and relays the run's SSE stream. Errors before the stream
   * starts are normal JSON errors; once the 200 and the first byte are sent,
   * failures are `run.failed` events from FastAPI.
   */
  @Post(':conversationId/messages')
  @UseGuards(AiUserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async sendMessage(
    @Req() req: AiReq,
    @Res() res: ServerResponse,
    @Param('conversationId', AiIdPipe) id: string,
    @Body() dto: SendMessageDto,
  ): Promise<void> {
    const key = header(req, 'idempotency-key')
    if (!key || !UUID.test(key))
      throw aiError(
        400,
        'AI_IDEMPOTENCY_KEY_INVALID',
        'Idempotency-Key must be a uuid',
      )
    const location = parseLocation(dto.location)
    const base = gatewayBase(req, dto.clientContext?.locale, PART_VERSIONS)
    const runId = uuidv7()
    const toolToken = this.toolTokens.mint({
      userId: req.user.sub,
      runId,
      conversationId: id,
    })
    const toolTokenExp = Math.floor(Date.now() / 1000) + toolTokenTtlS()
    const upstream = await this.gateway.openStream({
      ...base,
      method: 'POST',
      path: `/v1/conversations/${id}/runs`,
      headers: { ...base.headers, 'Idempotency-Key': key.toLowerCase() },
      body: {
        runId,
        text: dto.text,
        location,
        clientContext: dto.clientContext ?? {
          locale: base.locale,
          appVersion: header(req, 'x-app-version') ?? 'unknown+0',
        },
        toolToken,
        toolTokenExp,
      },
    })
    await relayStream(upstream, res, { requestId: base.requestId })
  }
}
