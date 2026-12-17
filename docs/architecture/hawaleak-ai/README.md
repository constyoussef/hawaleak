# Hawaleak AI — technical specification

Status: **Specification, 2026-12-16.** Not built. The founder approved the
architecture baseline and its ADRs on 2026-12-16
([ADR-064](../../decisions/ADR-064.md) to [ADR-074](../../decisions/ADR-074.md)).
**Implementation starts only when the founder approves this specification
and gives it a step in the [ADR-060](../../decisions/ADR-060.md) order.**

This folder is the single source of truth for the Hawaleak AI agent: the
backend, AI-service, infrastructure and mobile work. **This README holds the
canonical core**: every name, state, route, event, table, limit and
environment variable that more than one document uses. The other documents
refer to this core and must not redefine it. If a document seems to disagree
with this README, the README is right and the document is a bug.

## Phase 7 status (2026-12-17)

Built locally [EXISTING]: Arabic evaluation set and runner (`services/ai/tests/eval/`, 151 cases; fake-provider hard gates run in CI), security tests (pytest, Jest), load driver (`services/ai/tests/load/`), cost monitoring (`ai.run.cost`, `ai.budget.near_cap`, `app.ops.cost_report`), RUNBOOK section 14. Pending (founder): real-model evaluation, VPS and Neon load numbers, privacy page and store answers ([privacy-draft.md](./privacy-draft.md), DRAFT), legal review, staging full-flow run, and the `AI=on` decision. See [go-live-checklist.md](./go-live-checklist.md).

## What it is

An agent in the consumer app (Hawaleak, `apps/mobile`) that takes a need
("وين ألاقي ورق وقلم قريب مني؟" / "where can I find paper and a pen near
me?") and does several things in turn. It understands the request, plans
searches, calls Hawaleak's own search tools, judges the results, widens the
search when that's needed, and shows real places as interactive cards, a
map and actions. It never invents places, products, availability, prices,
distances or results ([`docs/ai/context.md`](../../ai/context.md): "never
show invented data to users").

## Documents

| # | File | Covers (brief §) |
| :--- | :--- | :--- |
| 1 | [README.md](./README.md) | Canonical core, glossary, status legend, open questions |
| 2 | [system-architecture.md](./system-architecture.md) | A: architecture, boundaries, the 7 diagrams; B: responsibility matrix |
| 3 | [architecture-decisions.md](./architecture-decisions.md) | ADR index (bodies in `docs/decisions/`), §6 trade-offs and risks |
| 4 | [database-design.md](./database-design.md) | C: `ai` schema, SQLAlchemy, Alembic, roles, pools, backups |
| 5 | [nestjs-api-specification.md](./nestjs-api-specification.md) | D: public `/ai/*` routes, the `modules/ai` gateway, error codes |
| 6 | [fastapi-service-specification.md](./fastapi-service-specification.md) | E: `services/ai` structure, modules, interfaces, run lifecycle |
| 7 | [agent-runtime.md](./agent-runtime.md) | F: states, planning, limits, expansion and stop rules; L: providers and model routing |
| 8 | [tool-contracts.md](./tool-contracts.md) | G: tool registry, every tool's contract, the `/internal/ai-tools/*` endpoints |
| 9 | [security-and-permissions.md](./security-and-permissions.md) | H: permission matrix, trust, injection, abuse, privacy |
| 10 | [streaming-protocol.md](./streaming-protocol.md) | I: SSE events, ordering, resume, cancellation, backpressure |
| 11 | [expo-workspace-integration.md](./expo-workspace-integration.md) | J: mobile client, state, workspace, component contracts |
| 12 | [location-and-search.md](./location-and-search.md) | K: location context, radius expansion, ranking, confidence, availability |
| 13 | [infrastructure-and-deployment.md](./infrastructure-and-deployment.md) | M: Compose, networking, secrets, health, deploy order; N: reliability and observability |
| 14 | [testing-and-evaluation.md](./testing-and-evaluation.md) | O: test plans, Arabic evaluation, acceptance criteria; P: performance and cost targets |
| 15 | [implementation-roadmap.md](./implementation-roadmap.md) | Q: phases 0–7 with scope, deliverables, acceptance, Definition of Done |
| 16 | [go-live-checklist.md](./go-live-checklist.md) | Phase 7 acceptance, operator tasks, founder decisions |
| 17 | [privacy-draft.md](./privacy-draft.md) | DRAFT privacy section and store answers (needs legal review) |

### Status legend (used in every document)

Every section, and every row where it matters, carries one of these tags:

- **[EXISTING]**: in the code today, with a file path.
- **[PROPOSED]**: part of this design, not built.
- **[CHANGE]**: a required change to existing code or docs, to be made when that phase is built.
- **[OPEN]**: an open question, listed again in [§ Open questions](#open-questions).
- **[FUTURE]**: deliberately left out of this first version.

## Decisions this spec stands on

The brief's baseline (approved), as recorded in ADR-064 to ADR-073:

- Expo apps talk only to NestJS (ADR-064).
- AI runs in a dedicated FastAPI service (ADR-065). That ADR supersedes [ADR-044](../../decisions/ADR-044.md) in part, for AI only; the core stays a modular monolith.
- FastAPI owns the AI conversation data (ADR-066), in an `ai` schema on the same Postgres (ADR-067).
- The agent is dynamic and multi-step, with bounded autonomy (ADR-068).
- It reaches app data only through tools (ADR-069).
- Responses stream as SSE through NestJS (ADR-070).
- Location is foreground-only (ADR-071).
- Deployment is Docker Compose (ADR-072).
- The agent runtime is native Python, with no LangGraph or LlamaIndex (ADR-073).

The founder's answers of 2026-12-16 (ADR-074):

1. **Signed-in only.** The assistant needs a signed-in account with `aud=app`. Signed-out users see a sign-in prompt at every AI entry point.
2. **Kept until the user deletes it.** Conversations stay until the user deletes one, or deletes all. Account deletion ([ADR-062](../../decisions/ADR-062.md)) deletes them all. This is a deliberate exception to [ADR-049](../../decisions/ADR-049.md)'s rule that searches are never linked to a person, so the privacy page and store answers must say so before release.
3. **Consumer app only.** Hawaleak Business and Hawaleak Delivery are [FUTURE].
4. **Medicine rule.** The agent never says whether a medicine is available, sold or in stock ([ADR-040](../../decisions/ADR-040.md), [ADR-059](../../decisions/ADR-059.md)). For a medicine request it shows nearby pharmacies, open ones first, with call and WhatsApp, and says that Hawaleak can't tell whether the medicine is there.

Repo rules this spec keeps:

- Routes have no global prefix (`main.ts` sets none), so there is no `/api/v1`.
- Responses are `{ data }`, and errors use the Nest shape plus `code`.
- Permissions come from `auth/permissions.ts`.
- A new route is added to `route-access.spec.ts`.
- Features sit behind an env flag that answers 404 when off.
- Every user-facing string goes in both locales (`@hawaleak/i18n`, ADR-061).
- No external map-provider data is stored ([ADR-055](../../decisions/ADR-055.md)).
- Distances are straight-line and labelled that way ([ADR-050](../../decisions/ADR-050.md)).
- pnpm only, one lockfile, Jest v29.

## Canonical core

### Repository layout

| Path | What | Status |
| :--- | :--- | :--- |
| `apps/api/src/modules/ai/` | NestJS AI gateway module: public `/ai/*` routes, SSE proxy, internal tool controllers under `/internal/ai-tools/*` | [PROPOSED] |
| `services/ai/` | FastAPI AI service (Python, `uv`, `pyproject.toml`). It sits outside the pnpm workspace globs (`apps/*`, `apps/web/*`, `packages/*`), so pnpm and turbo ignore it. Phase 1 built: settings, contracts base and error envelope, assertion verifier, `/healthz`, `/readyz`, JSON logging, Dockerfile, role SQL. Phase 2 built: `app/providers/` (adapter Protocol, `fake`, OpenAI over httpx, router, pricing), `app/runtime/` (states, planner, agent loop, policy, executor, run manager), `app/tools/` (registry, executor), `app/core/{limits,budget,cancel,circuit,events}.py`, `app/persistence/` (models, run stores, Redis store) | [EXISTING] Phase 1 (`services/ai/`); the rest [PROPOSED] |
| `services/ai/migrations/` | Alembic migrations for the `ai` schema only. `0001_baseline` creates no tables; `0002_runtime_tables` creates `conversations`, `messages`, `agent_runs`, `tool_executions`; `0003_conversation_tables` creates `message_parts`, `conversation_context`, `action_approvals` | [EXISTING] Phase 1, 2 and 4 (`services/ai/migrations/versions/`) |
| `packages/types/src/ai/` | TypeScript mirror of the public contracts: events, message parts, DTOs. The Pydantic models in `services/ai/app/contracts/` are the source; a CI contract test compares the JSON Schema exported by both sides | [PROPOSED] |
| `apps/mobile/src/` (layered, like the rest of the app): `app/ai/`, `components/ai/`, `hooks/useAi*.ts`, `store/useAiWorkspaceStore.ts`, `lib/ai/`, `i18n/ai.ts` | Consumer workspace: routes, client, stores, renderers ([expo-workspace-integration.md § 2](./expo-workspace-integration.md#2-folder-layout-decision-proposed)) | [PROPOSED] |

The brief's draft tree (`services/api`, `apps/business`,
`packages/contracts`) does not match the repo, so this layout replaces it.

### Feature flag

`AI=on|off`, read by the API. It defaults to **off**; unset means off. When
it's off, every `/ai/*` and `/internal/ai-tools/*` route answers **404**,
through an `AiEnabledGuard` built like `riders/riders-enabled.guard.ts`.
`GET /health` reports it as `ai` (`health.controller.ts`, next to
`onlineClaims` and `riders`). The plan is on in dev and off in production
until the founder turns it on. The mobile app shows AI entry points only
when `/health` says `ai: true`. A signed-out user who taps one gets the
sign-in prompt (ADR-074); the workspace itself opens only when signed in.

### Identity and permission

- New platform permission: **`ai.use`**. `auth/permissions.ts` grants it to `USER` and `PLACE_OWNER`. Staff roles don't get it in v1. It is never in `ADMIN_AUDIENCE_ONLY`.
- Every public `/ai/*` route uses `@UseGuards(AiEnabledGuard, JwtAuthGuard, PermissionGuard, AiAudienceGuard)` and `@Permission('ai.use')`. `AiAudienceGuard` requires `aud === 'app'`, because `PermissionGuard` alone also admits `business` and `admin` tokens for a held permission; any other audience gets 403 `AI_AUDIENCE_NOT_ALLOWED`. `ADMIN`'s permission set is built by exclusion in `permissions.ts`, so `'ai.use'` must also be added to that exclusion filter. Each route goes into `route-access.spec.ts`.
- The user identity is always `req.user.sub` (a `User.id` cuid) from the verified JWT. A conversation id or run id **never** proves ownership.
- **[OPEN] Consumer sign-in.** ADR-039's customer sign-in by phone isn't built yet. Today the consumer app can get a `USER` or `PLACE_OWNER` session with `aud=app` only through owner mode (`POST /auth/owner/login`, and `POST /auth/owner/signup` behind `ONLINE_CLAIMS`). Phase 0 of the roadmap settles this: either build ADR-039 sign-in, or reuse the owner-mode phone and password account as the consumer account.

### Service-to-service trust

| Direction | Mechanism | Secret | Lifetime | Claims |
| :--- | :--- | :--- | :--- | :--- |
| NestJS → FastAPI | `Authorization: Bearer <assertion>`, a JWT HS256 signed by NestJS | `AI_SERVICE_SECRET` | 60 s | `iss=hawaleak-api`, `aud=hawaleak-ai`, `sub` (user id), `sid` (session id), `locale` (`ar`\|`en`), `rid` (request id), `jti`, `iat`, `exp` |
| FastAPI → NestJS | `Authorization: Bearer <tool token>`, a JWT HS256 minted by NestJS when a run starts and passed to FastAPI in the run request | `AI_TOOLS_SECRET` | until the run deadline + 30 s (max 90 s) | `iss=hawaleak-api`, `aud=hawaleak-api-internal`, `sub` (user id), `run` (run id), `conv` (conversation id), `tools` (allowed tool names), `jti`, `exp` |

- FastAPI never receives the user's own JWT and never holds core database credentials.
- `/internal/ai-tools/*` is guarded by `InternalAiGuard`. The guard verifies the tool token, checks that the tool name is in `tools` and that the user still exists and isn't deleted, and rate-limits per run.
- nginx returns 404 for `location /internal/` on `api.hawaleak.com` (`deploy/vps/nginx/hawaleak.com.conf`). FastAPI reaches NestJS over the compose network at `http://api:4700`, never through the public host.
- The two secrets are different values, and both are different from `JWT_SECRET`.

### Public routes (NestJS, mobile-facing)

| Method and path | Purpose | Returns |
| :--- | :--- | :--- |
| `POST /ai/conversations` | Create a conversation (optional first message is **not** accepted here; send it with the messages route) | 201 `{ data: Conversation }` |
| `GET /ai/conversations?cursor=&limit=&status=` | List own conversations, newest activity first, cursor-paginated | `{ data: Conversation[], nextCursor: string \| null }` |
| `GET /ai/conversations/:conversationId?beforeMessageId=&limit=` | One conversation with a page of messages and their parts | `{ data: ConversationDetail }` |
| `PATCH /ai/conversations/:conversationId` | Rename (`title`) or archive or unarchive (`status`) | `{ data: Conversation }` |
| `DELETE /ai/conversations/:conversationId` | Hard delete one conversation and everything in it | 204 |
| `DELETE /ai/conversations` | Hard delete all own conversations | 204 |
| `POST /ai/conversations/:conversationId/messages` | Send a user message and start a run. Header `Idempotency-Key` (uuid) is required | `200 text/event-stream` |
| `GET /ai/runs/:runId` | Run status and usage summary | `{ data: RunStatus }` |
| `POST /ai/runs/:runId/cancel` | Cancel an active run | 202 `{ data: RunStatus }` |
| `GET /ai/runs/:runId/events` | Resume a run's stream after a cursor (`Last-Event-ID` header, or `?after=`) | `200 text/event-stream` |

"Resume an interrupted run" means re-attaching to its event stream with
`GET /ai/runs/:runId/events`. A run that reached `interrupted` (the service
restarted mid-run) is not continued. The client sends the message again,
using a new `Idempotency-Key`.

### Internal tool routes (NestJS, FastAPI-facing only)

| Method and path | Tool name | Wraps |
| :--- | :--- | :--- |
| `POST /internal/ai-tools/places-search` | `places.search` | `PlacesDiscoveryService.browse` (`GET /places/browse`, `places-discovery.service.ts`) |
| `POST /internal/ai-tools/places-nearby` | `places.nearby` | `PlacesDiscoveryService.findNearby` (`GET /places/nearby`, PostGIS `ST_DWithin` + KNN) |
| `POST /internal/ai-tools/place-details` | `places.details` | the public place read (`GET /places/:id`) for 1–10 ids |
| `POST /internal/ai-tools/categories-list` | `categories.list` | `GET /categories` |
| `POST /internal/ai-tools/areas-resolve` | `areas.resolve` | `AreaService.resolve` (`GET /areas/resolve`) and `GET /areas` |
| `POST /internal/ai-tools/catalog-search` | `catalog.search` | [FUTURE]: enabled when BL4c, the catalog (ADR-059), ships |

Every tool is **read-only** in v1. Every tool runs only through the public
read paths (`PUBLISHED_PLACE` / `PUBLIC_PLACE`), so it never returns hidden,
draft or internal fields. Distances come from NestJS only: in km, rounded
to 0.1, straight-line. Search expansion (a wider radius, another category,
another phrasing) is **runtime logic** in FastAPI, not a tool.

**Client actions** ([PROPOSED], Phase 6): `open_place`, `directions`,
`call`, `whatsapp`, `save_place`. The agent may only *propose* these as
`action_proposal` parts. The user's tap runs them in the app (saved places
are device-local, `useSavedStore`), so they need no server approval. The
approval mechanism (`ai.action_approvals`, `approval.required`, the
`awaiting_approval` state) is specified for future server-side sensitive
actions. No v1 tool needs it.

### Run states

`queued → running → completed | failed | cancelled | interrupted`, with
`running ⇄ awaiting_approval`. `awaiting_approval` isn't reachable in v1;
it exists only for the future approval-gated actions.

| State | Meaning | Terminal |
| :--- | :--- | :--- |
| `queued` | Accepted and persisted, waiting for a run slot | no |
| `running` | Agent loop executing | no |
| `awaiting_approval` | Paused on an action proposal that needs the user's approval (not in v1) | no |
| `completed` | Final answer persisted (may be partial results with a note) | yes |
| `failed` | Ended by an error or by exceeding a limit with nothing to show | yes |
| `cancelled` | Cancelled by the user, or by NestJS on account deletion | yes |
| `interrupted` | Lost when the service stopped (found by the startup sweep) | yes |

### Agent phases (shown to the user as status only, never as reasoning)

| Phase | User-facing status key (`ai.status.*`) | Arabic | English |
| :--- | :--- | :--- | :--- |
| `understanding` | `ai.status.understanding` | بنفهم طلبك… | Understanding your request… |
| `retrieving_context` | `ai.status.retrievingContext` | بنحدد مكانك… | Checking your location… |
| `planning` | `ai.status.planning` | بنرتّب البحث… | Planning the search… |
| `executing_tools` | `ai.status.searching` (or a tool-specific key) | بندوّر على أماكن قريبة… | Searching nearby places… |
| `evaluating` | `ai.status.comparing` | بنقارن النتائج… | Comparing results… |
| `responding` | `ai.status.responding` | بنجهّز الترشيحات… | Preparing recommendations… |

The service sends **keys**, never free text, for statuses. The app
translates them with `@hawaleak/i18n`. The model's chain of thought is
never stored as a user-visible part and never streamed.

### Limits (defaults; all configurable by env in `services/ai`)

| Limit | Env var | Default |
| :--- | :--- | :--- |
| Planning iterations per run | `AI_MAX_PLANNING_ITERATIONS` | 5 |
| Tool calls per run | `AI_MAX_TOOL_CALLS` | 12 |
| Parallel tool calls | `AI_MAX_PARALLEL_TOOLS` | 4 |
| Run wall-clock deadline | `AI_RUN_DEADLINE_S` | 40 |
| Retries per tool call | `AI_TOOL_MAX_RETRIES` | 2 |
| Per tool call timeout | per tool, in the registry | 3–5 s |
| Active runs per user | `AI_MAX_ACTIVE_RUNS_PER_USER` | 2 |
| Active runs per service instance | `AI_MAX_ACTIVE_RUNS` | 20 |
| Input tokens per run | `AI_MAX_INPUT_TOKENS` | 60000 |
| Output tokens per run | `AI_MAX_OUTPUT_TOKENS` | 4000 |
| Cost per run (USD micro-units) | `AI_MAX_RUN_COST_MICROS` | 10000 (= $0.01). **Decided 2026-12-16** (founder: OpenAI, $5 per month in total) |
| Cost per user per day | `AI_MAX_USER_DAILY_COST_MICROS` | 50000 (= $0.05). Decided 2026-12-16 |
| Cost for everyone per day | `AI_MAX_GLOBAL_DAILY_COST_MICROS` | 160000 (= $0.16; 31 days = $4.96, under the $5 monthly budget). Decided 2026-12-16 |
| User message length | (NestJS DTO) | 1000 characters |
| Messages per user per minute | (NestJS throttle) | 10 |
| Messages per user per day | `AI_MAX_USER_DAILY_MESSAGES` | 100 |

NestJS also applies its own run-request throttle (`@Throttle`). FastAPI
enforces every limit above; the values are starting points, not
guarantees.

### Data: the `ai` schema

Tables:

- `ai.conversations`
- `ai.messages`
- `ai.message_parts`
- `ai.agent_runs`
- `ai.tool_executions`
- `ai.conversation_context`
- `ai.action_approvals`
- `ai.attachments` [FUTURE: no images or voice in v1]

The full columns are in [database-design.md](./database-design.md). Fixed points:

- **Keys** are `uuid` (uuidv7, so ids sort by time). Python generates them, except **run ids, which NestJS generates**: the tool token carries the run id, so the id must exist before FastAPI creates the run ([nestjs-api-specification.md § 6.3](./nestjs-api-specification.md)).
- **Users** are referenced as `user_id text NOT NULL` (the `User.id` cuid), with **no foreign key** into `public."User"`. NestJS is the authority on whether the user exists.
- **Message part types** (`part_type`): `text`, `status`, `tool_call`, `tool_result`, `place_cards`, `product_cards`, `map`, `comparison`, `action_proposal`, `clarification`, `notice`, `error`.
- **Schema versions**: every part has `schema_version smallint`. The payload is JSONB, validated by the Pydantic model for (`part_type`, `schema_version`). Old versions stay renderable (see [streaming-protocol.md](./streaming-protocol.md) and [expo-workspace-integration.md](./expo-workspace-integration.md)).
- **Visibility**: `tool_call` and `tool_result` parts have `visibility = 'internal'` and are never sent to the app. User-visible parts are `visibility = 'user'`.
- **Roles**: the Postgres roles are `ai_migrator` (owns schema `ai`, runs Alembic) and `ai_app` (DML on `ai` only). Core tables in `public` grant nothing to `PUBLIC` or to `ai_app`, and that is the real wall: the `PUBLIC` pseudo-role keeps `USAGE` on schema `public`, so revoking it per role does not remove it ([database-design.md](./database-design.md)). The NestJS role gets no grants on `ai`; as the database owner it could grant itself access, so this is enforced by review and a CI check, not by Postgres alone.
- **Deletion**: NestJS calls FastAPI's `DELETE /v1/users/{userId}/data` inside account deletion (ADR-062) and when the user deletes all conversations. Deletes cascade inside `ai`.

### FastAPI internal API (called only by NestJS)

- `POST /v1/conversations`
- `GET /v1/conversations`
- `GET /v1/conversations/{id}`
- `PATCH /v1/conversations/{id}`
- `DELETE /v1/conversations/{id}`
- `POST /v1/conversations/{id}/runs` (returns SSE)
- `GET /v1/runs/{id}`
- `POST /v1/runs/{id}/cancel`
- `GET /v1/runs/{id}/events` (returns SSE)
- `DELETE /v1/users/{userId}/data`
- `GET /healthz` (liveness)
- `GET /readyz` (readiness: DB and Redis)

Every `/v1/*` call carries the NestJS assertion. FastAPI scopes every query
by the assertion's `sub`; a row with a different `user_id` gets **404**,
never 403.

### Streaming

The event types are:

1. `run.started`
2. `agent.thinking` (a status key, never reasoning)
3. `tool.started`
4. `tool.completed`
5. `message.delta`
6. `workspace.updated`
7. `approval.required`
8. `run.completed`
9. `run.failed`
10. `heartbeat`

Rules:

- **Ids.** SSE `id:` is `<runId>:<seq>`, where `seq` is a per-run integer starting at 1, gapless and increasing.
- **Buffer.** Events go into a Redis stream `ai:run:<runId>:events`, kept for 15 minutes after the run ends (`AI_EVENT_TTL_S=900`).
- **Persistence.** Final user-visible parts are persisted in `ai.message_parts`; `message.delta` text is persisted only as the final text part.
- **Decoupling.** The run is an asyncio task that keeps going when the client or NestJS disconnects.
- **Heartbeat.** One every 15 s. It carries `seq: 0` and **no SSE `id:` line**, so it never moves the client's cursor and is not stored in the Redis stream.
- **Terminal events.** Every run ends with exactly one: `run.completed` (state `completed`, with `outcome` one of `answered`, `partial_results`, `no_results`, `clarification`, `conversational`), or `run.failed` (with `state` one of `failed`, `cancelled`, `interrupted`, and a `reason`).
- **Wire casing.** Every JSON body and SSE payload is camelCase on every wire. Pydantic models use snake_case attributes with a `to_camel` alias ([fastapi-service-specification.md](./fastapi-service-specification.md)), so NestJS forwards without renaming.

The envelope:

```ts
interface AiEvent<TType extends AiEventType, TPayload> {
  id: `${string}:${number}`; // `<runId>:<seq>`
  type: TType;
  runId: string;
  conversationId: string;
  seq: number;
  at: string; // ISO-8601 UTC
  payload: TPayload;
}
```

The full payloads are in [streaming-protocol.md](./streaming-protocol.md).

### Availability states

One of `verified`, `business_reported`, `unknown`, `outdated`
([location-and-search.md](./location-and-search.md)). **Today every
result is `unknown`.** No table has availability with a timestamp: legacy
`MenuItem.available` and `Product.stock` (`place.prisma`) have none and
aren't used by any API. The catalog's available flag "with a time"
(ADR-059, BL4c) will give `business_reported`, and later `outdated` when
it's older than the freshness window. Nothing gives `verified` until a
verification process exists [FUTURE]. The agent never words `unknown` as
available.

### Error codes (UPPER_SNAKE, in the `code` field)

| Code | HTTP | Where |
| :--- | :--- | :--- |
| `AI_DISABLED` | 404 (flag off; no body code is sent, the route just doesn't exist) | NestJS |
| `AI_AUDIENCE_NOT_ALLOWED` | 403 | NestJS |
| `AI_CONVERSATION_NOT_FOUND` | 404 | NestJS / FastAPI |
| `AI_RUN_NOT_FOUND` | 404 | NestJS / FastAPI |
| `AI_RUN_ACTIVE` | 409: the conversation already has an active run | FastAPI |
| `AI_TOO_MANY_ACTIVE_RUNS` | 429: per-user active run limit | FastAPI |
| `AI_RATE_LIMITED` | 429: per-minute or per-day message limit | NestJS / FastAPI |
| `AI_BUDGET_EXCEEDED` | 429: daily cost cap | FastAPI |
| `AI_IDEMPOTENCY_CONFLICT` | 409: same key, different body | FastAPI |
| `AI_RUN_NOT_CANCELLABLE` | 409: run already terminal | FastAPI |
| `AI_UNAVAILABLE` | 503: FastAPI unreachable or not ready | NestJS |
| `AI_CURSOR_EXPIRED` | 410: resume cursor older than the event buffer | FastAPI |
| `AI_CURSOR_INVALID` | 400: malformed list cursor, `beforeMessageId` or `Last-Event-ID` | FastAPI |
| `AI_LOCATION_INVALID` | 400 | NestJS |
| `AI_IDEMPOTENCY_KEY_INVALID` | 400: `Idempotency-Key` missing or not a uuid | NestJS |
| `AI_CURSOR_INVALID` | 400: `cursor` or `Last-Event-ID` is malformed or belongs to another run (added Phase 4) | NestJS / FastAPI |
| `AI_NOT_IMPLEMENTED` | 501: reserved. No route answers it any more: the discovery tool routes (Phase 3) and the public `/ai/*` routes (Phase 4, NestJS half, 2026-12-17) are built | NestJS |

FastAPI-internal codes, never sent to the app (NestJS maps them):
`AI_UNAUTHENTICATED` (bad, expired or replayed assertion → 502),
`AI_INVALID_REQUEST` (NestJS sent a body FastAPI refuses → 502) and
`AI_INTERNAL` (→ 503 `AI_UNAVAILABLE`) and `AI_USER_DELETED` (403, 24 h after an account deletion wiped the user's data).

`run.failed` events carry their own `reason` values (see
[streaming-protocol.md](./streaming-protocol.md)). They are not HTTP codes.

### Environment variables

| Var | Service | Purpose |
| :--- | :--- | :--- |
| `AI` | api | Feature flag, on or off (default off) |
| `AI_SERVICE_URL` | api | `http://ai:4710` |
| `AI_SERVICE_SECRET` | api, ai | NestJS → FastAPI assertion key |
| `AI_TOOLS_SECRET` | api, ai | Tool-token key. FastAPI only forwards tokens and needs it only to read `exp`, so it can be unset in `ai` |
| `AI_REQUEST_TIMEOUT_MS` | api | Non-stream calls to FastAPI (default 5000) |
| `AI_DATABASE_URL` | ai | `ai_app` role connection (pooled) |
| `AI_MIGRATION_DATABASE_URL` | ai (migrate job) | `ai_migrator` role, direct (non-pooled) host |
| `AI_REDIS_URL` | ai | `redis://redis:6379/0` |
| `AI_API_BASE_URL` | ai | `http://api:4700` (tool calls) |
| `AI_PROVIDER_PRIMARY`, `AI_PROVIDER_FALLBACK` | ai | Provider adapter names: `openai` (decided 2026-12-16) or `fake` (tests and dev; refused when `SENTRY_ENVIRONMENT=production`). Fallback unset: the fallback is `AI_MODEL_FALLBACK` on the primary provider |
| `OPENAI_API_KEY` | ai | OpenAI credential. Replaces the unbuilt `AI_PROVIDER_<NAME>_API_KEY` pattern: with one provider the vendor's own name is clearer. Required when `openai` is used; never logged or committed |
| `OPENAI_BASE_URL` | ai | API base URL, default `https://api.openai.com/v1` |
| `AI_MODEL_SMALL`, `AI_MODEL_LARGE`, `AI_MODEL_FALLBACK` | ai | Model ids per router tier (routine steps, first plan and answer, fallback route). Config, never code |
| `AI_MODEL_PRICES` | ai | JSON object, per model id: `input_micros_per_mtok`, `output_micros_per_mtok`, optional `cached_input_micros_per_mtok` and `as_of`. USD micro-units per 1,000,000 tokens. Every configured model needs an entry or the service will not start |
| `AI_PROVIDER_TIMEOUT_S` | ai | Per model-call timeout (default 15), never more than the time left in the run |
| `AI_EVENT_TTL_S` | ai | Event buffer TTL after a run ends (900) |
| `AI_SSE_HEARTBEAT_S` | ai | Seconds of silence before an SSE heartbeat (15). Tests lower it |
| `AI_RUN_DEADLINE_S` | api, ai | Run deadline (40). The api reads it to set the tool token lifetime |
| `AI_MAX_GLOBAL_DAILY_COST_MICROS` | ai | Platform-wide daily cost cap (default 160000). Past it, new runs get `AI_BUDGET_EXCEEDED` before any provider call |
| `AI_SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE` | ai | Errors |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | ai, api | Optional trace export; unset means tracing stays off and costs nothing |
| `AI_*` limits | ai | See [Limits](#limits-defaults-all-configurable-by-env-in-servicesai) |

Ports: the API stays on `4700`. The `ai` service listens on **`4710`** on
the compose network only, with no `ports:` mapping. Redis runs on `6379`,
on the compose network only.

### Correlation ids

- **`requestId`** comes from an `X-Request-Id` set by NestJS. NestJS accepts an incoming value only from the app, if it's a uuid; otherwise it generates one. NestJS has no request ids today, so this is a [CHANGE], scoped to the `ai` module first.
- **`conversationId`** and **`runId`** go with every log line, span and event.
- **`toolExecutionId`** goes with each tool call.

NestJS → FastAPI forwards `X-Request-Id` and W3C `traceparent`. FastAPI →
NestJS tool calls forward both, plus `X-AI-Run-Id`.

### Registered names defined in other documents

These names are defined once in the document named, and are listed here so
that nobody defines them twice.

| Name | Defined in |
| :--- | :--- |
| `RunFailReason`: the `run.failed.reason` values, also stored in `agent_runs.failure_reason` | [streaming-protocol.md](./streaming-protocol.md) |
| Part payload schemas (`PlaceCardItem`, `MapPayload`, `ComparisonRow`, `ActionProposalPayload`, `ClarificationPayload`, `NoticePayload`, …) and `fallbackText` | [streaming-protocol.md](./streaming-protocol.md) |
| Notice keys (`medicineUnknown`, `availabilityUnknown`, `partialResults`, `radiusWidened`, `hoursUnknown`, `nothingFound`, `resultsOutsideArea`, `categoryNotAvailable`, `locationApproximate`) and the `ai.*` i18n keys | [streaming-protocol.md](./streaming-protocol.md), [expo-workspace-integration.md](./expo-workspace-integration.md) |
| `LocationContext` (`gps` / `area` / `none`) | [location-and-search.md § 2](./location-and-search.md#2-location-context-contract-proposed) |
| Redis keys: `ai:run:<runId>:events`, `ai:active:<userId>`, `ai:cancel:<runId>`, `ai:jti:<jti>`, `ai:budget:<userId>:<yyyymmdd>` (and `ai:budget:global:<yyyymmdd>`, `ai:msgs:<userId>:<yyyymmdd>`, UTC days, 2-day TTL), `ai:dup:<userId>:<hash>`, `ai:user:<userId>:deleted` | [fastapi-service-specification.md](./fastapi-service-specification.md), [security-and-permissions.md](./security-and-permissions.md) |
| Agent models (`IntentFrame`, `Plan`, `Candidate`, …), evidence classes 0–3, expansion rules E1–E5, stop rules S1–S6 | [agent-runtime.md](./agent-runtime.md) |
| Ranking and merging keys | [location-and-search.md § 8](./location-and-search.md), applied in [agent-runtime.md § 3.8](./agent-runtime.md) |
| Tool registry types (`ToolSpec`, `ToolKind`, `ToolErrorType`) and tool output views (`AiPlaceView`, `AiPlaceDetail`, …) | [tool-contracts.md](./tool-contracts.md) |
| Columns, constraints, indexes, the `backup_ro` role | [database-design.md](./database-design.md) |
| NestJS guards and services (`AiEnabledGuard`, `AiAudienceGuard`, `AiUserThrottlerGuard`, `InternalAiGuard`, `AiGatewayService`, `AiToolsService`) | [nestjs-api-specification.md](./nestjs-api-specification.md) |
| Compose profile `ai`, metrics `ai_*`, the log field `userIdHash` | [infrastructure-and-deployment.md](./infrastructure-and-deployment.md) |
| Header `X-AI-Part-Versions` (the part versions the app can render) | [streaming-protocol.md](./streaming-protocol.md), [nestjs-api-specification.md](./nestjs-api-specification.md) |

## Glossary

| Term | Meaning |
| :--- | :--- |
| Run | One execution of the agent for one user message. It produces one assistant message |
| Part | A typed piece of a message (`message_parts` row). One message has many parts |
| Workspace | The adaptive area in the app that shows parts as cards, a map, a comparison, actions and status, not only a chat column |
| Tool | A named, schema-checked capability in the FastAPI registry. Each one maps to one `/internal/ai-tools/*` endpoint |
| Tool token | A per-run JWT that lets FastAPI call the listed tools for one user until the deadline |
| Assertion | The short JWT NestJS sends to FastAPI to say who the user is |
| Expansion | Runtime step that widens a search (radius, category, phrasing) when results are too few |
| Place | A Hawaleak `Place` row: a branch of a `Business` (ADR-038). The brief's "business" in tool names means place |
| Area | A managed `Area` (centre + radius, ADR-015, ADR-032); one `areaId` per place |

## Open questions

Each document links back here. Nothing in this list blocks writing the
spec. Items marked **(phase gate)** block the phase named.

1. **Consumer sign-in** [DECIDED 2026-12-17: reuse phone + password]. AI users sign in with the owner-mode account (`/auth/owner/login`, `/auth/owner/signup`; a new sign-up is a `USER`, which has `ai.use`). ADR-039 OTP is not built for this. Built in Phase 5 as the sign-in sheet `apps/mobile/src/app/ai/sign-in.tsx`.
2. ~~**Model providers and budget** (phase gate: Phase 2)~~ **Decided 2026-12-16 (founder): provider OpenAI, total model budget $5 per month.** Defaults: global $0.16 per day, per user $0.05 per day, per run $0.01 (see Limits). Still open, to be measured with a real key: Arabic (Egyptian dialect) quality, tool-calling reliability, latency from the VPS and data-use terms for the chosen models. Model ids and prices stay config.
3. **Where AI sits in the ADR-060 order** (phase gate: Phase 1): AI isn't in the 3-month plan, so the founder picks the step.
4. **Privacy page and store answers** (phase gate: release): they must state that AI conversations are linked to the account and kept until deleted, and how to delete them. Legal review under Egypt's law 151/2020 (already an ADR-049 future item).
5. **React Native SSE client** (phase gate: Phase 5): Expo's `expo/fetch` streaming versus a small SSE library. The app has no streaming client today, and choosing one adds a dependency, which needs approval.
6. **VPS capacity**: memory headroom for `ai` + `redis` next to `api`, `web-landing` and `web-admin` on the current VPS. To be measured in Phase 1.
7. **Neon plan limits**: the free plan's connection and compute limits with a second pool. Measured in Phase 1; may need the paid plan.
8. **Catalog timing**: `catalog.search` and `product_cards` depend on BL4c. Until then, "products" are matched only through `offerings` and menu item names inside `places.search`.
9. **Staff access**: should `ADMIN` get `ai.use` for testing in production, or only in dev? v1 says no.
10. **Conversation titles**: generated by the model after the first run (costs a call) or taken from the first message's first words (free)? v1: first words, editable.
11. **Daily backup role** (phase gate: Phase 1): the `postgres-backup` dump connects as the Neon owner role, which has no grants on `ai`, so `pg_dump` would fail once the schema exists. The spec proposes a read-only `backup_ro` role (`pg_read_all_data`); it must be confirmed on Neon before the `ai` schema is created ([database-design.md](./database-design.md)).
12. **Deleted conversations in backups**: Neon PITR and the dumps (kept up to 6 months) still hold deleted conversations, and a restore would bring them back. Is a small deletion ledger (no user id) needed so restores can re-apply deletions? The privacy text must match the answer.
13. **Cheap accounts** (phase gate: Phase 7): phone sign-up without an SMS code (P2.8) makes many accounts cheap. Per-user caps don't stop that. The spec adds a platform-wide daily cost cap and the `AI=off` kill switch; limits for new accounts are open.
14. **Data coverage for the headline example**: only six categories are seeded today (pharmacy, restaurant, clinic, cafe, barbershop, gym). There is no stationery, bookshop, supermarket or kiosk category, so "paper and a pen" is answered only through `offerings` text and will often be an honest "nothing found" in Faqous. That's correct behaviour, but the demo depends on ADR-005's daily-needs categories and on collection.
15. **Secret rotation**: rotating `AI_SERVICE_SECRET` or `AI_TOOLS_SECRET` fails the runs in flight. A two-key overlap window is [FUTURE].
