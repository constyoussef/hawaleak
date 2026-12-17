# Hawaleak AI: NestJS API specification

Status: **Specification, 2026-12-16.** Part of the [Hawaleak AI specification](./README.md) (brief §D). **Phase 3 built for the internal tool endpoints and `InternalAiGuard` (2026-12-16), see [tool-contracts.md §15](./tool-contracts.md#15-as-built-nestjs-phase-3-2026-12-16).** **Phase 4 built for the public routes, the gateway, the SSE relay and the account-deletion hook (2026-12-17), see [§ 15](#15-as-built-nestjs-phase-4-2026-12-17).** Routes, error codes, env vars, limits, claims and event names come from the README core and are linked, not redefined.

Related: [fastapi-service-specification.md](./fastapi-service-specification.md) (the other side of every call), [tool-contracts.md](./tool-contracts.md) (the internal tool contracts), [streaming-protocol.md](./streaming-protocol.md) (SSE events), [location-and-search.md](./location-and-search.md) (the location contract), [security-and-permissions.md](./security-and-permissions.md), [database-design.md](./database-design.md).

## 1. Role of NestJS [PROPOSED]

NestJS is the only backend the apps talk to ([ADR-064](../../decisions/ADR-064.md)). For AI it does five things and nothing else:

1. Checks the feature flag, the sign-in, the permission and the audience.
2. Signs a short assertion that tells FastAPI who the user is, and mints a tool token when a run starts.
3. Validates the request shape and forwards it. It never reads or writes the `ai` schema.
4. Proxies the answer, and the SSE stream, in real time, without buffering it.
5. Serves the internal tool endpoints that FastAPI calls, by wrapping the existing public read services.

It does not plan, call a model, store conversations or decide anything about content ([responsibility matrix](./system-architecture.md#12-responsibility-matrix-b-proposed)).

## 2. Module layout [PROPOSED]

`apps/api/src/modules/ai/` follows the existing layout (`<name>.module.ts`, controllers, services, `dto/`).

| File | Purpose |
| :--- | :--- |
| `ai.module.ts` | Imports `PrismaModule`, `PlacesModule`, `CategoriesModule`, `AreaModule`. Provides the services and guards below. Registered in `app.module.ts` |
| `ai-enabled.guard.ts` | `aiEnabled()` and `AiEnabledGuard`. Same shape as `riders/riders-enabled.guard.ts`: `AI=on` only; anything else is 404 |
| `ai-audience.guard.ts` | `AiAudienceGuard`: 403 `AI_AUDIENCE_NOT_ALLOWED` unless the token `aud` is `app`. See [§3.2](#32-why-a-separate-audience-guard) |
| `ai-throttler.guard.ts` | `AiUserThrottlerGuard`: per-user key, coded 429. See [§3.3](#33-per-user-throttling) |
| `ai.controller.ts` | Conversation routes: create, list, read, rename and archive, delete one, delete all, and `POST .../messages` |
| `ai-runs.controller.ts` | Run routes: status, cancel, resume events |
| `ai-gateway.service.ts` | HTTP client to FastAPI. Plain calls and the streaming proxy |
| `ai-assertion.ts` | Signs the 60 s assertion. Signs the tool token (with `tool-token.ts` types) |
| `ai-error.ts` | `aiError(status, code, message)` and the upstream-error mapper. A copy of the pattern used privately in `account.service.ts` (`coded`) |
| `uuid7.ts` | A 15-line `uuidv7()` using `crypto.randomBytes`. See [§6.3](#63-who-creates-the-run-id) |
| `dto/` | Request DTOs (class-validator). Listed in [§5](#5-public-routes-proposed) |
| `internal/ai-tools.controller.ts` | `POST /internal/ai-tools/*` |
| `internal/ai-tools.service.ts` | Delegates to existing services, with the `ai` caller context, and projects results |
| `internal/internal-ai.guard.ts` | `InternalAiGuard`: verifies the tool token |
| `internal/tool-token.ts` | Tool token claims type, signer, verifier |
| `internal/dto/` | Tool input DTOs (one per tool, in [tool-contracts.md](./tool-contracts.md)) |

Public response types are mirrored in `packages/types/src/ai/` ([README layout](./README.md#repository-layout)); they are defined in [§4](#4-shared-types-packagestypessrcai-proposed).

**No new npm dependency.** The HTTP client is Node 22's global `fetch` (undici is built into Node; the API image is `node:22-alpine` and `@types/node` is 22). It streams a response body as a web `ReadableStream`, supports `AbortSignal`, and needs no wrapper. `axios` is not used: it is not in the API and it is not built for streaming a body through. JWT signing uses `@nestjs/jwt` (`JwtService`), already installed. [OPEN: none; if a retry or circuit-breaker library is wanted later it needs approval.]

## 3. Cross-cutting rules [PROPOSED]

### 3.1 Guards, order and the response shape

Every public route:

```ts
@UseGuards(AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard)
@Permission('ai.use')
```

Order matters. The flag is first, so while `AI=off` even an unauthenticated caller gets the same 404 as for a route that does not exist ([README](./README.md#feature-flag)). `JwtAuthGuard` verifies the token and re-checks the session and role (`JwtStrategy`). `PermissionGuard` needs the `ai.use` permission. `AiAudienceGuard` needs `aud === 'app'`. The message route adds `AiUserThrottlerGuard` after these four.

- **Responses** are `{ data }` or `{ data, nextCursor }`. Errors use the Nest shape plus `code`: `{ statusCode, message, error, code }`.
- **Identity** is `req.user.sub`. The controller passes it to the gateway, which signs it into the assertion. No handler reads a user id from a body, a query or a path.
- **No ownership check in NestJS.** NestJS holds no conversation data, so it can't check ownership. FastAPI scopes every query by the assertion `sub` and answers 404 for a row that isn't the user's ([README](./README.md#fastapi-internal-api-called-only-by-nestjs)). NestJS never trusts a `conversationId` or `runId`: it passes them as path parameters after a shape check (`ParseUUIDPipe`) and nothing else.

### 3.2 Why a separate audience guard

`PermissionGuard` only refuses a `delivery` token everywhere and an `app` token on admin-only permissions. `route-access.spec.ts` states that `business` "holds exactly what `app` holds", and the `admin` audience is admitted for any permission the role holds. So `ai.use` alone would admit a `business` or `admin` token of a `USER` or `PLACE_OWNER`. The README rule is `aud === 'app'` only ([identity and permission](./README.md#identity-and-permission)). `AiAudienceGuard` enforces it:

```ts
@Injectable()
export class AiAudienceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<{ user?: JwtPayload }>().user
    const aud = user?.aud
    const isApp = Array.isArray(aud) ? aud.length === 1 && aud[0] === 'app' : aud === 'app'
    if (!isApp) throw aiError(403, 'AI_AUDIENCE_NOT_ALLOWED', 'The assistant is available in the Hawaleak app only')
    return true
  }
}
```

### 3.3 Per-user throttling

The existing `ThrottlerGuard` keys by client IP (its default tracker). Behind nginx, many users share an IP (a café, a mobile carrier NAT), and one user can change IP. For AI the limit must follow the **account**. `AiUserThrottlerGuard` overrides the tracker and the error:

```ts
@Injectable()
export class AiUserThrottlerGuard extends ThrottlerGuard {
  // JwtAuthGuard has already run, so req.user is set. Fall back to the IP if it is not.
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as JwtPayload | undefined
    return user?.sub ? `ai:user:${user.sub}` : `ai:ip:${String(req.ip)}`
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const res = context.switchToHttp().getResponse<{ setHeader(k: string, v: string): void }>()
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil(detail.timeToBlockExpire || detail.timeToExpire))))
    throw aiError(429, 'AI_RATE_LIMITED', 'Too many messages. Try again in a moment.')
  }
}
```

| Route | Limit (per user) | Decorator |
| :--- | :--- | :--- |
| `POST .../messages` | **10 per minute** ([README limits](./README.md#limits-defaults-all-configurable-by-env-in-servicesai)) | `@Throttle({ default: { limit: 10, ttl: 60_000 } })` |
| `POST .../cancel` | 30 per minute | same pattern |
| `GET .../events` (resume) | 30 per minute | same pattern |
| Other conversation and run routes | 120 per minute | same pattern |

The throttler store is in memory, one API instance (the existing setup; there is no Redis in the API). It resets on restart, and it is not shared if the API is ever scaled out. That is acceptable: it is a first filter. FastAPI enforces the real per-user per-minute and per-day limits too (`AI_RATE_LIMITED`, daily `AI_MAX_USER_DAILY_MESSAGES`).

### 3.4 Request id and trace

NestJS sets `X-Request-Id` on every AI call: it accepts an incoming value only if it is a uuid, otherwise it generates one ([README correlation ids](./README.md#correlation-ids)). It forwards `X-Request-Id` and `traceparent` to FastAPI and puts the id in the assertion as `rid`. This is a [CHANGE]: the API has no request ids today, so the helper starts inside the `ai` module (a small `requestIdOf(req)` function) and can be promoted later.

## 4. Shared types (`packages/types/src/ai/`) [PROPOSED]

The Pydantic models in `services/ai/app/contracts/` are the source. These are the TypeScript mirrors for the routes in this file. The part payloads and event payloads are in [streaming-protocol.md](./streaming-protocol.md).

```ts
// packages/types/src/ai/conversation.ts
export type AiConversationStatus = 'active' | 'archived'
export type AiTitleSource = 'auto' | 'user' | 'model'

export interface AiConversation {
  id: string
  title: string | null
  titleSource: AiTitleSource
  status: AiConversationStatus
  createdAt: string // ISO-8601 UTC
  updatedAt: string
  lastMessageAt: string
  messageCount: number
}

export type AiPartType =
  | 'text' | 'status' | 'tool_call' | 'tool_result' | 'place_cards' | 'product_cards'
  | 'map' | 'comparison' | 'action_proposal' | 'clarification' | 'notice' | 'error'

/** Only `visibility = 'user'` parts are ever returned to the app. */
export interface AiMessagePart {
  id: string
  ordinal: number
  partType: AiPartType
  schemaVersion: number
  /** Narrowed per `partType` by the union in streaming-protocol.md. */
  payload: Readonly<Record<string, unknown>>
}

export interface AiMessage {
  id: string
  seq: number
  role: 'user' | 'assistant'
  status: 'complete' | 'partial' | 'failed'
  runId: string | null
  createdAt: string
  parts: AiMessagePart[]
}

export interface AiConversationDetail {
  conversation: AiConversation
  messages: AiMessage[] // oldest first within the page
  hasMoreBefore: boolean
}

// packages/types/src/ai/run.ts
export type AiRunState =
  | 'queued' | 'running' | 'awaiting_approval'
  | 'completed' | 'failed' | 'cancelled' | 'interrupted'
export type AiRunPhase =
  | 'understanding' | 'retrieving_context' | 'planning'
  | 'executing_tools' | 'evaluating' | 'responding'

export interface AiRunStatus {
  id: string
  conversationId: string
  state: AiRunState
  phase: AiRunPhase | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  deadlineAt: string
  failureReason: string | null // values in streaming-protocol.md
  userMessageId: string
  assistantMessageId: string | null
  lastEventSeq: number
  usage: { planningIterations: number; toolCalls: number; inputTokens: number; outputTokens: number }
}

// packages/types/src/ai/request.ts
export type AiLocationMode = 'gps' | 'area' | 'none'

export interface AiLocationContext {
  mode: AiLocationMode
  lat?: number // gps only
  lng?: number // gps only
  accuracyM?: number // gps only
  capturedAt?: string // gps only, ISO-8601
  areaSlug?: string // area only
}

export interface AiClientContext {
  locale: 'ar' | 'en'
  appVersion: string
}

export interface AiSendMessageBody {
  text: string
  location?: AiLocationContext
  clientContext?: AiClientContext
}

export interface AiErrorBody {
  statusCode: number
  message: string
  error: string
  code: string
}
```

Cost (`cost_micros`) is **not** in `AiRunStatus`. The app never sees money.

## 5. Public routes [PROPOSED]

All routes use [§3.1](#31-guards-order-and-the-response-shape). Auth column: `S` = the guard stack of §3.1. Ids in paths use `ParseUUIDPipe`; a malformed id is 400 (Nest default), not 404.

| Method and path | Request DTO | Response | Idempotent | Throttle |
| :--- | :--- | :--- | :--- | :--- |
| `POST /ai/conversations` | none (empty body) | 201 `{ data: AiConversation }` | no | general |
| `GET /ai/conversations?cursor=&limit=&status=` | `ListConversationsQueryDto` | `{ data: AiConversation[], nextCursor: string \| null }` | yes | general |
| `GET /ai/conversations/:conversationId?beforeMessageId=&limit=` | `ConversationHistoryQueryDto` | `{ data: AiConversationDetail }` | yes | general |
| `PATCH /ai/conversations/:conversationId` | `UpdateConversationDto` | `{ data: AiConversation }` | yes | general |
| `DELETE /ai/conversations/:conversationId` | none | 204 | yes | general |
| `DELETE /ai/conversations` | none | 204 | yes | general |
| `POST /ai/conversations/:conversationId/messages` | `SendMessageDto` + header `Idempotency-Key` | `200 text/event-stream` | by key | **10/min** |
| `GET /ai/runs/:runId` | none | `{ data: AiRunStatus }` | yes | general |
| `POST /ai/runs/:runId/cancel` | none | 202 `{ data: AiRunStatus }` | yes | 30/min |
| `GET /ai/runs/:runId/events?after=` | `ResumeQueryDto` + header `Last-Event-ID` | `200 text/event-stream` | yes | 30/min |

Each route calls one FastAPI route from the [internal API](./README.md#fastapi-internal-api-called-only-by-nestjs) and returns its data. The mapping is one to one:

| Public route | FastAPI call |
| :--- | :--- |
| `POST /ai/conversations` | `POST /v1/conversations` |
| `GET /ai/conversations` | `GET /v1/conversations` |
| `GET /ai/conversations/:id` | `GET /v1/conversations/{id}` |
| `PATCH /ai/conversations/:id` | `PATCH /v1/conversations/{id}` |
| `DELETE /ai/conversations/:id` | `DELETE /v1/conversations/{id}` |
| `DELETE /ai/conversations` | `DELETE /v1/users/{userId}/data` (same route as account deletion, with `userId = req.user.sub`) |
| `POST /ai/conversations/:id/messages` | `POST /v1/conversations/{id}/runs` |
| `GET /ai/runs/:id` | `GET /v1/runs/{id}` |
| `POST /ai/runs/:id/cancel` | `POST /v1/runs/{id}/cancel` |
| `GET /ai/runs/:id/events` | `GET /v1/runs/{id}/events` |

### 5.1 DTOs

```ts
// dto/send-message.dto.ts
import { Transform, Type } from 'class-transformer'
import {
  IsIn, IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateNested,
  IsNumber, Max, Min, IsISO8601, ValidateIf,
} from 'class-validator'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

export class ClientContextDto {
  @IsIn(['ar', 'en'])
  locale!: 'ar' | 'en'

  /** Same format as the X-App-Version header: `<native>+<js build>`. */
  @IsString()
  @MaxLength(32)
  @Matches(/^[^+\s]+\+\d{1,9}$/)
  appVersion!: string
}

/** Shape of the location the app may send. The rules live in location-and-search.md. */
export class LocationContextDto {
  @IsIn(['gps', 'area', 'none'])
  mode!: 'gps' | 'area' | 'none'

  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsNumber() @Min(-90) @Max(90)
  lat?: number

  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsNumber() @Min(-180) @Max(180)
  lng?: number

  @IsOptional()
  @IsNumber() @Min(0) @Max(100_000)
  accuracyM?: number

  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsISO8601({ strict: true })
  capturedAt?: string

  /** Same pattern as the Area slug in the existing public DTOs. */
  @ValidateIf((o: LocationContextDto) => o.mode === 'area')
  @Matches(/^[a-z][a-z0-9-]{1,39}$/)
  areaSlug?: string
}

export class SendMessageDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text!: string

  /**
   * Kept as a plain object here and validated in `parseLocation()`, so a bad
   * location answers 400 AI_LOCATION_INVALID instead of the generic list of
   * validation messages.
   */
  @IsOptional()
  @IsObject()
  location?: Record<string, unknown>

  @IsOptional()
  @ValidateNested()
  @Type(() => ClientContextDto)
  clientContext?: ClientContextDto
}
```

```ts
// dto/conversations.dto.ts
export class UpdateConversationDto {
  @IsOptional()
  @Transform(trim)
  @IsString() @MinLength(1) @MaxLength(80)
  title?: string

  @IsOptional()
  @IsIn(['active', 'archived'])
  status?: 'active' | 'archived'
  // A body with neither field is 400: checked in the controller with a 'at least one field' guard.
}

export class ListConversationsQueryDto {
  @IsOptional() @IsString() @MaxLength(200) @Matches(/^[A-Za-z0-9_-]+$/)
  cursor?: string // opaque base64url; NestJS never decodes it

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit: number = 20

  @IsOptional() @IsIn(['active', 'archived'])
  status: 'active' | 'archived' = 'active'
}

export class ConversationHistoryQueryDto {
  @IsOptional() @IsUUID()
  beforeMessageId?: string

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit: number = 30
}

export class ResumeQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  after?: number
}
```

`parseLocation()` converts the raw object with `plainToInstance(LocationContextDto, raw)`, runs `validateSync` with `whitelist` and `forbidNonWhitelisted`, and throws `aiError(400, 'AI_LOCATION_INVALID', …)` on any problem. It then applies the rules that need a clock: for `gps`, `capturedAt` may be at most 10 minutes old and at most 1 minute in the future; `accuracyM`, if present, at most 100 000. The meaning of each field, the handling of low accuracy and the manual-area path are owned by [location-and-search.md](./location-and-search.md).

### 5.2 Per-route behaviour

**`POST /ai/conversations`.** Creates an empty conversation. A first message is **not** accepted here ([README](./README.md#public-routes-nestjs-mobile-facing)); the app sends it with the messages route. Errors: 404 (flag off), 401, 403 `AI_AUDIENCE_NOT_ALLOWED`, 503 `AI_UNAVAILABLE`.

**`GET /ai/conversations`.** `status` defaults to `active`. `nextCursor` comes from FastAPI. An invalid cursor is a 400 from FastAPI, passed through.

**`GET /ai/conversations/:conversationId`.** Returns the newest page of messages unless `beforeMessageId` is set. Parts with `visibility = 'internal'` are never returned (FastAPI filters; NestJS does not filter because it never inspects part contents). The request forwards `X-AI-Part-Versions` ([database-design.md §5](./database-design.md#5-part-schema-versioning-proposed)) unchanged. 404 `AI_CONVERSATION_NOT_FOUND` for an unknown or foreign id.

**`PATCH /ai/conversations/:conversationId`.** At least one of `title` (1 to 80 characters, trimmed) and `status`. A rename sets `titleSource = 'user'`. Archive is `status: 'archived'`; unarchive is `status: 'active'`. Archiving does not cancel an active run.

**`DELETE /ai/conversations/:conversationId`.** Hard delete of the conversation and everything in it. If a run is active, FastAPI cancels it first, then deletes. 204, also when called twice (idempotent: the second call is 404 `AI_CONVERSATION_NOT_FOUND`; the app treats 404 on delete as done).

**`DELETE /ai/conversations`.** Deletes all of the caller's AI data. It calls the same FastAPI route as account deletion ([database-design.md §9](./database-design.md#9-user-references-and-deletion-proposed)). 204.

**`GET /ai/runs/:runId`.** The run must belong to the caller, or 404 `AI_RUN_NOT_FOUND`.

**`POST /ai/runs/:runId/cancel`.** Only an explicit cancel stops a run. 202 with the run status (state may still be `running` for a moment). A run already terminal is 409 `AI_RUN_NOT_CANCELLABLE`.

## 6. `POST /ai/conversations/:conversationId/messages` [PROPOSED]

### 6.1 Contract

| Part | Rule |
| :--- | :--- |
| Headers in | `Authorization: Bearer <access token>` (aud `app`); `Idempotency-Key: <uuid>` **required**; `Accept: text/event-stream`; `X-App-Version` (existing, read by the version gate); `X-AI-Part-Versions` (optional) |
| Body | `SendMessageDto`: `text` 1 to 1000 characters after trimming; optional `location`; optional `clientContext` |
| Idempotency scope | The user. Key + user identify one run; FastAPI stores it in `ai.agent_runs` |
| Same key, same body | FastAPI replays: it answers with the **same run's** stream from `seq` 1. No second run, no second model cost |
| Same key, different body | 409 `AI_IDEMPOTENCY_CONFLICT`. FastAPI compares a hash of (`text`, `location`, `clientContext`) |
| Missing or malformed key | 400, code `AI_IDEMPOTENCY_KEY_INVALID` (new code, listed at the end of this file) |
| Success | `200`, `Content-Type: text/event-stream; charset=utf-8`, first event `run.started` |
| Errors **before** the stream starts | JSON error, status and `code` as below. The app tells them from a stream by `Content-Type` |
| Errors **after** the stream starts | They are events (`run.failed`). The HTTP status is already 200 |

Errors the route can return before the stream starts:

| Status | `code` | When | From |
| :--- | :--- | :--- | :--- |
| 400 | (Nest validation) | `text` empty or over 1000, bad `clientContext` | NestJS |
| 400 | `AI_LOCATION_INVALID` | Bad `location` | NestJS |
| 400 | `AI_IDEMPOTENCY_KEY_INVALID` | Header missing or not a uuid | NestJS |
| 401 | (Nest) | No or bad token | NestJS |
| 403 | `AI_AUDIENCE_NOT_ALLOWED` | `aud` isn't `app` | NestJS |
| 403 | (Nest) | Role lacks `ai.use` | NestJS |
| 404 | none | Flag off | NestJS |
| 404 | `AI_CONVERSATION_NOT_FOUND` | Unknown or not the caller's | FastAPI |
| 409 | `AI_RUN_ACTIVE` | The conversation already has an active run | FastAPI |
| 409 | `AI_IDEMPOTENCY_CONFLICT` | Same key, different body | FastAPI |
| 429 | `AI_RATE_LIMITED` | Over 10 per minute (NestJS) or the per-minute and daily message limits (FastAPI). Has `Retry-After` | both |
| 429 | `AI_TOO_MANY_ACTIVE_RUNS` | Over `AI_MAX_ACTIVE_RUNS_PER_USER` | FastAPI |
| 429 | `AI_BUDGET_EXCEEDED` | Daily cost cap | FastAPI |
| 503 | `AI_UNAVAILABLE` | FastAPI unreachable, not ready, or answered 5xx before the stream | NestJS |

### 6.2 Flow

```mermaid
sequenceDiagram
    participant App as Mobile app
    participant API as NestJS ai.controller
    participant GW as AiGatewayService
    participant AI as FastAPI
    participant Run as Run task (asyncio)

    App->>API: POST /ai/conversations/c1/messages (Bearer, Idempotency-Key, body)
    API->>API: AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard
    API->>API: AiUserThrottlerGuard (10 per minute per user)
    API->>API: validate SendMessageDto, parseLocation, parse Idempotency-Key
    API->>GW: startRun(user, conversationId, body, key)
    GW->>GW: runId = uuidv7, sign assertion (60 s), mint tool token
    GW->>AI: POST /v1/conversations/c1/runs (Bearer assertion, Idempotency-Key, X-Request-Id, body incl. tool_token)
    AI->>AI: verify assertion, scope by sub, check limits and idempotency
    AI->>Run: create run, start task
    AI-->>GW: 200 text/event-stream, run.started
    GW-->>API: web ReadableStream
    API-->>App: 200 text/event-stream, flushHeaders, then pipe chunks
    Run-->>AI: events (Redis stream and SSE)
    AI-->>API: SSE chunks
    API-->>App: SSE chunks, no buffering
    Note over App,API: If the app disconnects, NestJS closes the upstream read. The run keeps going
    Run-->>AI: run.completed
    AI-->>API: last chunk, stream ends
    API-->>App: stream ends
```

### 6.3 Who creates the run id

The tool token carries the run id (`run` claim), and FastAPI must receive the token **in** the run request. So the id has to exist before FastAPI creates the run. NestJS generates it (`uuid7.ts`, uuidv7, so ids still sort by time) and sends it in the body as `runId`. FastAPI uses it as `ai.agent_runs.id` and refuses a value that isn't a uuidv7. On an idempotent replay FastAPI ignores the new `runId` and the new token, and streams the existing run. The README records this.

### 6.4 The run request to FastAPI

The body is `StartRunIn` of [fastapi-service-specification.md](./fastapi-service-specification.md). JSON is camelCase on every wire, so the gateway sends the validated public fields as they are and adds the ones it owns.

```ts
// What AiGatewayService sends. FastAPI's Pydantic model is the source.
import type { LocationContext } from '@hawaleak/types' // packages/types/src/ai/location.ts

export interface AiRunRequest {
  runId: string // uuidv7 made by NestJS (6.3)
  text: string
  location: LocationContext // gps | area | none, exactly as validated (location-and-search.md § 2)
  clientContext: { locale: 'ar' | 'en'; appVersion: string }
  toolToken: string // see section 7
  toolTokenExp: number // epoch seconds, advisory
}
```

In area mode no point is sent: the runtime reads the area through `areas.resolve`, and cards show no distance ([location-and-search.md § 2](./location-and-search.md#2-location-context-contract-proposed)).

Headers to FastAPI: `Authorization: Bearer <assertion>`, `Idempotency-Key`, `X-Request-Id`, `traceparent` (if present), `X-AI-Part-Versions` (if present), `Accept: text/event-stream`.

If `clientContext.locale` is missing, NestJS uses the first language of `Accept-Language` if it is `ar` or `en`, else `ar` (the app default). The assertion `locale` claim gets the same value.

### 6.5 Streaming proxy

The gateway opens the upstream with `fetch`, and the controller pipes the body to the Express response. Rules:

1. Headers set **before** the first byte: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`. Then `res.flushHeaders()`.
2. **No buffering.** Chunks are written as they arrive. NestJS does not parse, count or reassemble events. This also keeps the proxy independent of the event format.
3. **Backpressure.** `stream.pipeline(Readable.fromWeb(body), res)` honours `res.write()` returning `false`. A slow client slows the read from FastAPI, and FastAPI's own backpressure rules apply ([streaming-protocol.md](./streaming-protocol.md)).
4. **Client closes the connection** (`res.on('close')` before the stream ended): NestJS aborts **its own** upstream read (`AbortController`) and releases resources. **It does not cancel the run.** The run is an asyncio task in FastAPI, decoupled from the HTTP connection ([README streaming rules](./README.md#streaming)). Only `POST /ai/runs/:runId/cancel` stops a run. The app re-attaches with `GET /ai/runs/:runId/events`.
5. **Upstream ends or breaks mid-stream.** NestJS ends the response. It writes no event of its own. The client sees a stream that closed without `run.completed` or `run.failed`, and resumes by the cursor.
6. **Timeouts.** Time to the response headers: 10 s (`AbortController`, cleared when headers arrive). After that no total timeout: a run lasts up to `AI_RUN_DEADLINE_S` and FastAPI sends a heartbeat every 15 s. NestJS keeps a **silence watchdog**: if no byte arrives from FastAPI for 45 s (three missed heartbeats), it aborts its upstream read and ends the response, and the client resumes by cursor. The undici body timeout (300 s) is only a backstop. If nginx sits in front, `proxy_buffering off` and a `proxy_read_timeout` above 60 s are needed on the API location ([§12](#12-changes-required-elsewhere-change)).
7. **Compression.** None. There is no `compression` middleware in `main.ts` today, and one would buffer.

```ts
// ai-gateway.service.ts (shape, not final code)
async openRunStream(req: GatewayRequest): Promise<{ status: number; body: ReadableStream<Uint8Array>; abort: () => void }> {
  const controller = new AbortController()
  const headerTimer = setTimeout(() => controller.abort(), 10_000)
  let response: Response
  try {
    response = await fetch(`${this.baseUrl}${req.path}`, {
      method: req.method,
      headers: this.headers(req),
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
      signal: controller.signal,
    })
  } catch {
    throw aiError(503, 'AI_UNAVAILABLE', 'The assistant is not available right now')
  } finally {
    clearTimeout(headerTimer)
  }
  if (!response.ok || !response.body) throw await mapUpstreamError(response)
  return { status: response.status, body: response.body, abort: () => controller.abort() }
}
```

`baseUrl` is `AI_SERVICE_URL` (`http://ai:4710`). It is the only host the gateway can reach: paths are built from a fixed list of FastAPI routes, never from user input.

### 6.6 Resume: `GET /ai/runs/:runId/events`

- The cursor is the `Last-Event-ID` header (`<runId>:<seq>`) or `?after=<seq>`. If both are present the header wins.
- A `Last-Event-ID` whose run part isn't `:runId` is 400.
- No cursor means "from the start" (`seq` 1).
- FastAPI replays the events after the cursor from the Redis stream, then follows the live run. If the cursor is older than the buffer (15 minutes after the run ended) it answers 410 `AI_CURSOR_EXPIRED`; the app then reads the final result from `GET /ai/conversations/:id`.
- The proxy rules of [§6.5](#65-streaming-proxy) apply. A terminal run replays its events and closes the stream.
- "Resume an interrupted run" means this route ([README](./README.md#public-routes-nestjs-mobile-facing)). A run that reached `interrupted` is not continued: the app sends the message again with a new `Idempotency-Key`.

## 7. Assertion and tool token [PROPOSED]

Claims, lifetimes and secrets are in [README: service-to-service trust](./README.md#service-to-service-trust). This is the signing code.

```ts
// ai-assertion.ts
export interface AiAssertionClaims {
  iss: 'hawaleak-api'
  aud: 'hawaleak-ai'
  sub: string // User.id
  sid: string // session id
  locale: 'ar' | 'en'
  rid: string // request id
  jti: string
  iat: number
  exp: number // iat + 60
}

@Injectable()
export class AiAssertionService {
  constructor(private readonly jwt: JwtService, private readonly config: ConfigService) {}

  sign(user: { sub: string; sid?: string }, locale: 'ar' | 'en', rid: string): string {
    const secret = this.config.getOrThrow<string>('AI_SERVICE_SECRET')
    return this.jwt.sign(
      { sub: user.sub, sid: user.sid ?? 'none', locale, rid },
      { secret, algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-ai', expiresIn: 60, jwtid: randomUUID() },
    )
  }
}
```

```ts
// internal/tool-token.ts
export const AI_TOOL_NAMES = [
  'places.search', 'places.nearby', 'places.details', 'categories.list', 'areas.resolve',
] as const // catalog.search is added only when BL4c ships
export type AiToolName = (typeof AI_TOOL_NAMES)[number]

export interface AiToolTokenClaims {
  iss: 'hawaleak-api'
  aud: 'hawaleak-api-internal'
  sub: string // user id
  run: string // run id
  conv: string // conversation id
  tools: AiToolName[]
  jti: string
  exp: number // run deadline + 30 s, at most 90 s from now
}
```

- Both use `JwtService` with an **explicit** `secret` per call (`AI_SERVICE_SECRET`, `AI_TOOLS_SECRET`), so neither can be verified with `JWT_SECRET`, and the app's access tokens can't be used on `/internal/*`. The module must not register `JwtModule` with a default secret.
- The tool token lifetime is `AI_RUN_DEADLINE_S + 30` seconds, capped at 90. The API reads `AI_RUN_DEADLINE_S` too (default 40, same value as `services/ai`; Compose passes one value to both). The README env table lists it for both services.
- `conv` is taken from the path without an ownership check. If the conversation isn't the user's, FastAPI answers 404 before it ever uses the token. The token alone grants only the read-only tools for that user.
- Startup check: the module fails to boot if `AI=on` and either secret is missing, shorter than 32 characters, or equal to `JWT_SECRET` or to each other.
- A deleted-account call ([database-design.md §9](./database-design.md#9-user-references-and-deletion-proposed)) signs an assertion for the deleted `sub`. That is the one place an assertion is made for a tombstoned user, and only for `DELETE /v1/users/{userId}/data`.

## 8. Internal tool endpoints [PROPOSED]

Full request and response contracts belong to [tool-contracts.md](./tool-contracts.md). This section is the controller, the guard, token verification and error mapping.

### 8.1 Controller

```ts
@Controller('internal/ai-tools')
@UseGuards(AiEnabledGuard, InternalAiGuard)
@UsePipes(toolValidationPipe) // whitelist, forbidNonWhitelisted, transform; failures are 400 TOOL_INPUT_INVALID
export class AiToolsController {
  constructor(private readonly tools: AiToolsService) {}

  @Post('places-search')   @AiTool('places.search')    placesSearch(@Body() dto: PlacesSearchToolDto, @AiCallerParam() c: AiCaller) { return this.tools.placesSearch(dto, c) }
  @Post('places-nearby')   @AiTool('places.nearby')    placesNearby(@Body() dto: PlacesNearbyToolDto, @AiCallerParam() c: AiCaller) { return this.tools.placesNearby(dto, c) }
  @Post('place-details')   @AiTool('places.details')   placeDetails(@Body() dto: PlaceDetailsToolDto, @AiCallerParam() c: AiCaller) { return this.tools.placeDetails(dto, c) }
  @Post('categories-list') @AiTool('categories.list')  categoriesList(@Body() dto: CategoriesListToolDto, @AiCallerParam() c: AiCaller) { return this.tools.categoriesList(dto, c) }
  @Post('areas-resolve')   @AiTool('areas.resolve')    areasResolve(@Body() dto: AreasResolveToolDto, @AiCallerParam() c: AiCaller) { return this.tools.areasResolve(dto, c) }
  // POST catalog-search: [FUTURE], absent until BL4c
}
```

`@AiTool(name)` is a metadata decorator the guard reads. `AiCaller` is `{ kind: 'ai'; userId: string; runId: string; conversationId: string; tool: AiToolName }`, built by the guard from the verified token and attached to the request. These routes have no `JwtAuthGuard` and no `PermissionGuard`: the caller is a service, and the user is the token's `sub`. In `route-access.spec.ts` they appear with roles `-` ([§12](#12-changes-required-elsewhere-change)).

### 8.2 `InternalAiGuard`

**Built (Phase 3):** steps 1 to 6 below are implemented in `internal/internal-ai.guard.ts`. The per-user cache (5 s) and the per-run counter (40, `TOOL_RATE_LIMITED`) are in memory per API process; run entries are dropped when the token's `exp` passes.

In order:

1. **Not through the proxy.** Refuse (404) if the request carries `X-Forwarded-For` or `X-Real-IP`. nginx already returns 404 for `/internal/`; this is the second layer. FastAPI calls `http://api:4700` directly and sends neither.
2. **Token.** `Authorization: Bearer <token>`. Verify with `AI_TOOLS_SECRET`, `HS256` only, `iss = hawaleak-api`, `aud = hawaleak-api-internal`, not expired (no clock leeway beyond 5 s). Failure: 401, code `TOOL_NOT_ALLOWED`.
3. **Run header.** `X-AI-Run-Id` must equal the token `run`. Failure: 403 `TOOL_NOT_ALLOWED`.
4. **Tool allowed.** The route's `@AiTool` name must be in the token `tools`. Failure: 403 `TOOL_NOT_ALLOWED`.
5. **User still valid.** `prisma.user.findUnique({ where: { id: sub }, select: { role: true, deletedAt: true } })`. Refuse (403 `TOOL_NOT_ALLOWED`) if the row is missing, `deletedAt` is set, or `roleHas(role, 'ai.use')` is false. The result is cached in memory for 5 seconds per user, so a run's burst of calls costs one query.
6. **Per-run limit.** In memory, per `run`: at most 40 calls (a ceiling above `AI_MAX_TOOL_CALLS` times attempts) until the token expires. Over it: 429 `TOOL_RATE_LIMITED`. The entry is dropped when the token expires. [OPEN: 40 is a starting value.]

### 8.3 Delegation: the `ai` caller context

`AiToolsService` calls the **same services** the public routes use. It adds no query of its own:

| Tool | Calls |
| :--- | :--- |
| `places.search` | `PlacesDiscoveryService.browse(query, {}, false, false)` |
| `places.nearby` | `PlacesDiscoveryService.findNearby(query, false, false)` |
| `places.details` | `PlacesService.findOne(id, false)` for each id (up to 10), until the batch method in [tool-contracts.md §Required additions](./tool-contracts.md#12-required-additions-change) exists (**built this way**) |
| `categories.list` | `CategoriesService.listPublic()` |
| `areas.resolve` | `AreaService.resolve(lat, lng)` or `AreaService.list(false)` |

Rules of the `ai` caller:

- `staff` is always `false`. There is no code path where an AI call passes `true`. This gives `PUBLISHED_PLACE` and `PUBLIC_OMIT`, and LIVE areas only.
- `legacyOnly` is `false` (the AI is a new client; it sees every active category).
- The service **projects** every result into the small `AiPlaceView` type before it returns ([tool-contracts.md §8](./tool-contracts.md#8-output-projection-and-untrusted-text-proposed)). It never returns the Prisma row. Fields that the public read returns but the agent doesn't need (`rating`, counters, `images` beyond the cover, `navigation`, hours rows) are dropped in NestJS, not in FastAPI.
- Request-scoped logging records tool name, run id, user id, duration and result count. It records no query text and no coordinates.

### 8.4 Error mapping (tool side)

Tool errors use the Nest shape plus a `code` from the tool error types ([tool-contracts.md](./tool-contracts.md)):

| Cause | Status | `code` |
| :--- | :--- | :--- |
| Bad token, wrong run, tool not allowed, user deleted | 401 or 403 | `TOOL_NOT_ALLOWED` |
| Input fails the DTO (including unknown fields) | 400 | `TOOL_INPUT_INVALID` |
| Per-run limit | 429 | `TOOL_RATE_LIMITED` |
| Place or area not found or not public (same answer for both) | 404 | `TOOL_NOT_FOUND` |
| Unexpected exception inside a service (Prisma error is never leaked) | 500 | `TOOL_UPSTREAM_ERROR` |

`TOOL_TIMEOUT` is raised by FastAPI when its own timeout fires; NestJS never returns it. An existing service `NotFoundException` is translated to `TOOL_NOT_FOUND` by an exception filter scoped to `AiToolsController`.

## 9. Error mapping (public side) [PROPOSED]

`mapUpstreamError(response)` in `ai-error.ts`:

| FastAPI answers | NestJS returns | Note |
| :--- | :--- | :--- |
| Network error, timeout, connection refused | 503 `AI_UNAVAILABLE` | `Retry-After: 5` |
| 5xx | 503 `AI_UNAVAILABLE` | Logged with the FastAPI `code` and the request id; Sentry |
| 401 or 403 (assertion refused) | 503 `AI_UNAVAILABLE` | A secret or clock problem. Logged at error level. Never shown to the user |
| 400 or 422 | 503 `AI_UNAVAILABLE` for 422; 400 passed through for a known code (a bad cursor) | A 422 means NestJS and FastAPI contracts disagree. Sentry |
| 404, 409, 410, 429 with a known `code` | The same status and `code` | Message passed through. `Retry-After` is copied |
| Anything else | 503 `AI_UNAVAILABLE` | |

A response body from FastAPI is never forwarded as-is unless its `code` is in the README table. NestJS builds the error body itself (`statusCode`, `message`, `error`, `code`).

`AI_UNAVAILABLE` also answers when FastAPI's `/readyz` fails, but NestJS does not probe it per request. It learns from the failing call. After 5 consecutive failed calls NestJS answers `AI_UNAVAILABLE` immediately for 10 seconds (a small in-memory circuit breaker in the gateway), so a down service does not tie up requests. [OPEN: the thresholds; measure.]

**The core app keeps working when AI is down.** No non-AI route calls FastAPI. The AI routes fail fast with 503. `/health` doesn't depend on FastAPI ([§11](#11-health-change)).

## 10. Idempotency summary [PROPOSED]

| Case | Result |
| :--- | :--- |
| First request with key K | New run; stream from `seq` 1 |
| Retry with K, same body, run still active | The same run's stream, from `seq` 1 (the app dedupes by event `id`) |
| Retry with K, same body, run finished | The same run's events from the buffer if still there, else the persisted final message is returned as a replay of `run.started` and `run.completed` with the stored parts [OPEN: FastAPI spec decides which] |
| Retry with K, different body | 409 `AI_IDEMPOTENCY_CONFLICT` |
| Same K from another user | No clash: the scope is the user |
| New message while a run is active | 409 `AI_RUN_ACTIVE` (the partial unique index in [database-design.md §4.4](./database-design.md#44-aiagent_runs-proposed)) |

The app creates one `Idempotency-Key` per user action and reuses it for every retry of that action.

## 11. Health [CHANGE]

`GET /health` (`health.controller.ts`) gets one field, `ai`, next to `onlineClaims` and `riders`:

```ts
return { status: 'ok', onlineClaims: onlineClaimsEnabled(), riders: ridersEnabled(), ai: aiEnabled() }
```

It reports **only the flag**. It does not call FastAPI. Reasons: `/health` is the platform's liveness probe and it checks the database; if it depended on FastAPI, an AI outage would make the whole API look down and restart it. `/health` must stay `ok` while FastAPI is down. The app shows AI entry points when `ai` is true and the user is signed in; a failing AI route shows the app's own error state. FastAPI health lives on `/healthz` and `/readyz` and is watched by Compose and by monitoring ([infrastructure-and-deployment.md](./infrastructure-and-deployment.md)).

## 12. Changes required elsewhere [CHANGE]

| File | Change |
| :--- | :--- |
| `apps/api/src/modules/auth/permissions.ts` | Add `'ai.use'` to `PLATFORM_PERMISSIONS`. Add it to the `USER` and `PLACE_OWNER` sets. **Add `p !== 'ai.use'` to the `ADMIN` filter** (ADMIN builds its set by exclusion, so it would gain `ai.use` silently, against [README open question 9](./README.md#open-questions)). `DATA_ENTRY` gets nothing. Not in `ADMIN_AUDIENCE_ONLY` |
| `apps/api/src/modules/auth/route-access.spec.ts` | Add an `AI` block to the expected routes (below). The spec checks the guard string exactly and that `business` and `admin` audiences pass `PermissionGuard`: that is why `AiAudienceGuard` is in the string |
| `apps/api/src/modules/health/health.controller.ts` | Add `ai: aiEnabled()` |
| `apps/api/src/modules/auth/account.service.ts` | After the `$transaction` in `deleteAccount`, call `AiGatewayService.deleteUserData(user.id, auth.sid)` with the retries of [database-design.md §9](./database-design.md#9-user-references-and-deletion-proposed). It never fails the request. `AuthModule` imports `AiModule` for the gateway (or the gateway moves to a small shared module) |
| `apps/api/src/app.module.ts` | Import `AiModule` |
| NestJS jobs | `ai-user-data-reconcile`, daily, disabled when `AI` is off |
| `apps/api/.env.example` | Add the vars below |
| `deploy/vps/nginx/hawaleak.com.conf` | In the `api.hawaleak.com` server add `location /internal/ { return 404; }`, and for `/ai/` add `proxy_buffering off; proxy_cache off; proxy_read_timeout 120s; proxy_http_version 1.1; proxy_set_header Connection "";` so SSE passes through. Reload nginx after |
| `packages/types/src/ai/` | The types of [§4](#4-shared-types-packagestypessrcai-proposed) and an `index.ts` export |
| `docs/ai/` | The AI privacy exception ([ADR-074](../../decisions/ADR-074.md)) beside ADR-049 |

`route-access.spec.ts` rows to add:

```
POST /ai/conversations | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
GET /ai/conversations | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
GET /ai/conversations/:conversationId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
PATCH /ai/conversations/:conversationId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
DELETE /ai/conversations/:conversationId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
DELETE /ai/conversations | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
POST /ai/conversations/:conversationId/messages | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard,AiUserThrottlerGuard | PLACE_OWNER,USER
GET /ai/runs/:runId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
POST /ai/runs/:runId/cancel | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard,AiUserThrottlerGuard | PLACE_OWNER,USER
GET /ai/runs/:runId/events | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard,AiUserThrottlerGuard | PLACE_OWNER,USER
POST /internal/ai-tools/places-search | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/places-nearby | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/place-details | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/categories-list | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/areas-resolve | AiEnabledGuard,InternalAiGuard | -
```

Because the spec reads guards from class- and handler-level `@UseGuards`, the guard list for the routes with throttling is declared on the handler after the class-level guards; keep the declared order identical to the strings above when the code is written.

Env vars added to `apps/api/.env.example` (values commented, default off):

```
# AI assistant (docs/architecture/hawaleak-ai). Off unless AI=on.
AI=off
# AI_SERVICE_URL=http://ai:4710
# AI_SERVICE_SECRET=      # >= 32 chars; NestJS -> FastAPI assertion key
# AI_TOOLS_SECRET=        # >= 32 chars; tool-token key; different from the line above and from JWT_SECRET
# AI_REQUEST_TIMEOUT_MS=5000
# AI_RUN_DEADLINE_S=40    # must equal the value in services/ai
```

## 13. Test plan [PROPOSED]

| Test | Checks |
| :--- | :--- |
| `route-access.spec.ts` | The rows above; `business` and `admin` tokens are refused by `AiAudienceGuard` (403 `AI_AUDIENCE_NOT_ALLOWED`) |
| Flag | With `AI` unset or `off`, every `/ai/*` and `/internal/ai-tools/*` route is 404, with and without a token |
| DTOs | `text` of 0, 1 and 1001 characters (and whitespace only); `location` variants (gps without lng, area without slug, future `capturedAt`) answer `AI_LOCATION_INVALID`; `Idempotency-Key` missing, not a uuid |
| Throttle | The 11th message in a minute from one user is 429 `AI_RATE_LIMITED` with `Retry-After`; two users behind one IP don't share a counter |
| Gateway (fake FastAPI server in the test) | Assertion claims and 60 s expiry; `Authorization` is the assertion, never the user's JWT; error mapping table; stream is forwarded chunk by chunk (a test server that sends two chunks 200 ms apart; the client sees the first before the second exists) |
| Disconnect | Client closes the socket mid-stream: upstream read is aborted, no cancel request is sent, run continues (fake FastAPI records no cancel) |
| Internal guard | Token with wrong secret, `aud`, expiry, run header, tool name; deleted user; role without `ai.use`; `X-Forwarded-For` present; 41st call |
| Projection | A place with `notes`, `rating`, `wifiSsid`, staff fields never produces them in the tool response |
| Health | `/health` is `ok` with the fake FastAPI down; `ai` mirrors the flag |
| Account deletion | `deleteAccount` calls `deleteUserData` after commit; a FastAPI failure doesn't fail the deletion; a refused deletion (`SOLE_OWNER`) doesn't call FastAPI |

## 14. Names this document defines

Defined here and registered in the [README](./README.md#registered-names-defined-in-other-documents): `AiAudienceGuard`, `AiUserThrottlerGuard`, `AiToolsService`, `ai-error.ts`, `uuid7.ts`, error code `AI_IDEMPOTENCY_KEY_INVALID` (400), request header `X-AI-Part-Versions`, request header `X-AI-Run-Id` (already in README correlation ids, used here as a check), `AiCaller`, the `runId` and `clientContext` fields in the run request, and the cron job `ai-user-data-reconcile`.

## 15. As built: NestJS Phase 4 [EXISTING] (2026-12-17)

Built in `apps/api/src/modules/ai/`: `ai-gateway.service.ts`, `ai-stream.ts`, `ai-request.ts`, `ai-id.pipe.ts`, `uuid7.ts`, `dto/{send-message,conversations}.dto.ts`, the two controllers (no longer 501), `ai-error.ts` (`mapUpstreamError`), and `jobs/ai-user-data-reconcile.job.ts`. `packages/types/src/ai/` holds the mirror. Tests: `ai-proxy.http.spec.ts` (real HTTP against a fake FastAPI), `ai-stream.spec.ts`, `ai-contract.spec.ts`.

| Spec said | Built | Why |
| :--- | :--- | :--- |
| Success body of a list: FastAPI `ConversationPage` | The controller turns `{ items, nextCursor }` into `{ data: items, nextCursor }`; every other success body is wrapped as `{ data: <body> }` unchanged | The only route whose upstream shape differs from the public one |
| 401/403/422 from FastAPI answer 502 (README) or 503 (§ 9) | 503 `AI_UNAVAILABLE` with `Retry-After: 5`, logged at error level with the upstream status and code | One client-visible code; the app has no 502 code. §9 wins |
| 400 for a bad cursor (§ 9: "a known code") | New code `AI_CURSOR_INVALID` (400), passed through from FastAPI, also used by NestJS for a `Last-Event-ID` of another run | The README had no code for it. FastAPI must answer this code for a bad `cursor` |
| `accuracyM` optional for `gps` (§ 5.1 DTO) | Required for `gps` | `location-and-search.md` lists it as required, and FastAPI's `GpsLocation` requires it: an optional field would silently turn a location into `none` |
| Extra fields in a location | 400 `AI_LOCATION_INVALID` (not dropped) | A client bug stays visible; the forwarded location holds only the fields of its mode |
| `clientContext` missing: use `Accept-Language` | Locale from `Accept-Language`; `appVersion` from `X-App-Version` (else `unknown+0`), because FastAPI's `StartRunIn.client_context` is required | |
| Part events filtered by `visibility` in the relay | Not done: the relay never inspects events (FastAPI never sends internal parts) | Keeps the relay format-independent, as § 6.5 rule 2 says |
| `AiAudienceGuard` etc. on "other routes" with a 120 per minute user limit | Unchanged from Phase 1: only messages (10), cancel (30) and events (30) have the per-user limit | `route-access.spec.ts` rows kept as they were |
| Circuit breaker | 5 consecutive failures (network, timeout, 5xx) open it for 10 s. A 4xx never counts | As § 9 |
| Tool token to FastAPI | Body fields `toolToken` and `toolTokenExp` (the token's `exp`, epoch seconds), `runId` is a uuidv7 made by NestJS | § 6.3 and 6.4 |
| Account deletion retry and job | `AiGatewayService.deleteUserData(userId, sid)`: 3 retries after the first try, 0.5 / 1 / 2 s, 15 s timeout per call, never throws, called without `await` after the commit and only when `AI=on`. Daily job `ai-user-data-reconcile` (03:30 Cairo, lock via `JobRunner`) repeats it for accounts deleted in the last 7 days, 500 at a time | database-design § 9 steps 2 to 4. Both skipped while `AI` is off |
| Stream timeouts | 10 s to headers; 45 s silence watchdog (`SILENCE_WATCHDOG_MS`); no total timeout | § 6.5 rule 6 |
| `AiAvailabilityInterceptor` | Kept: while `/healthz` fails every route answers 503 before the handler runs | Phase 1 behaviour |
| `Retry-After` of a mapped error | Set by `AiRequestLogInterceptor` (copied from FastAPI for 429, `5` for 503) | One place sets it |

The relay (`relayStream`) is the only code that touches the stream: headers, a read loop over the web `ReadableStream`, `res.write` per chunk with a wait for `drain`, abort on client close, abort on 45 s of silence, end of response when the upstream ends or breaks. No parsing, no compression middleware exists in `main.ts`.

