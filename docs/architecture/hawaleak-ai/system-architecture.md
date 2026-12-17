# System architecture (A) and responsibility matrix (B)

Status: **[PROPOSED]**, specification 2026-12-16. Nothing here is built.
Names, routes, states, events, limits and env vars come from the
[README canonical core](./README.md). This file links to them and does not
redefine them. Existing code is tagged **[EXISTING]** with a file path.

## 1. Overview [PROPOSED]

Hawaleak AI adds two things to the platform:

1. A NestJS module, `apps/api/src/modules/ai/`, that is the only thing the
   Expo app talks to. It authenticates, authorises, validates, proxies the
   stream and serves the tools.
2. A FastAPI service, `services/ai/`, that owns the agent runtime and the AI
   conversation data. It reaches Hawaleak data only by calling tools on
   NestJS.

Two more pieces are new infrastructure: a Redis container (event buffer,
counters, cancel keys) and an `ai` schema in the same Neon Postgres
([ADR-067](../../decisions/ADR-067.md)).

Six rules shape every diagram below.

| # | Rule | Source |
| :--- | :--- | :--- |
| 1 | The Expo app talks only to NestJS | ADR-064 |
| 2 | FastAPI is reachable only on the compose network, port 4710 | [README ports](./README.md#environment-variables) |
| 3 | FastAPI never holds core database credentials and never sees the user's JWT | [README trust](./README.md#service-to-service-trust) |
| 4 | The agent reads Hawaleak data only through tools (read-only in v1) | ADR-069 |
| 5 | The AI service owns `ai.*` tables. NestJS has no grants on `ai` | [README data](./README.md#data-the-ai-schema) |
| 6 | The AI is optional. Flag off means 404. AI down must not touch core screens | [README flag](./README.md#feature-flag) |

## 2. Components [PROPOSED unless tagged]

| Component | Runtime | Port | Exposure | Status |
| :--- | :--- | :--- | :--- | :--- |
| Expo consumer app (`apps/mobile`) | Expo SDK 57, RN 0.86 | none | internet client | [EXISTING] |
| Host nginx (`api.hawaleak.com`) | host nginx | 443 | internet | [EXISTING] `deploy/vps/nginx/hawaleak.com.conf` |
| NestJS API (`apps/api`) | NestJS 11 | 4700 | `127.0.0.1:4700` for host nginx, and the compose network | [EXISTING] `docker-compose.yaml` |
| FastAPI AI service (`services/ai`) | Python 3.12, uvicorn | 4710 | compose network only | [PROPOSED] |
| Redis | `redis:7-alpine` | 6379 | compose network only | [PROPOSED] |
| Neon Postgres | Neon, PG 18 | 5432 | external, TLS | [EXISTING] |
| `web-landing`, `web-admin` | Next.js | 4701, 4702 | loopback | [EXISTING] |
| Model provider(s) | external HTTPS | 443 | outbound only | [OPEN] README question 2 |

## 3. Diagram 1: high-level architecture [PROPOSED]

Solid arrows are calls. The tool path goes back from FastAPI to NestJS.
There is no arrow from the app to FastAPI, and none from FastAPI to the core
tables.

```mermaid
flowchart LR
  subgraph Device["User device"]
    APP["Expo consumer app<br/>apps/mobile AI workspace"]
  end

  subgraph Edge["VPS host"]
    NGX["Host nginx<br/>api.hawaleak.com"]
  end

  subgraph Compose["Docker Compose network"]
    API["NestJS API 4700<br/>modules/ai gateway<br/>core modules"]
    AI["FastAPI AI service 4710<br/>runtime and ai.* owner"]
    RDS[("Redis 6379<br/>events and counters")]
  end

  subgraph Neon["Neon Postgres"]
    CORE[("public schema<br/>core data")]
    AIS[("ai schema<br/>conversations and runs")]
  end

  PROV["Model provider<br/>external HTTPS"]

  APP -->|"HTTPS JWT aud app"| NGX
  NGX -->|"proxy"| API
  API -->|"assertion JWT 60 s"| AI
  AI -->|"tool token JWT"| API
  API -->|"Prisma role"| CORE
  AI -->|"ai_app role"| AIS
  AI --> RDS
  AI -->|"chat and tool calling"| PROV
```

Why this shape:

- The app has one backend and one auth system. The AI is one more module
  behind it.
- FastAPI is a worker that can be restarted, scaled or removed without a
  change to the app.
- The two Postgres schemas live in one Neon project, but the roles are
  disjoint. A bug in the AI service cannot read a user's password hash.

## 4. Boundaries and why each exists [PROPOSED]

| Boundary | Crossing | Why it exists | Kind |
| :--- | :--- | :--- | :--- |
| App to NestJS | HTTPS, JWT with `aud=app` | One public surface, one auth system, one place for rate limits and the feature flag | trust |
| NestJS to FastAPI | assertion JWT (`AI_SERVICE_SECRET`), 60 s | FastAPI must not trust the network. It trusts only a signed identity from NestJS | trust |
| FastAPI to NestJS | tool token JWT (`AI_TOOLS_SECRET`), per run | The agent gets read-only access to a named list of tools for one user and one run. Nothing else | trust, authority |
| FastAPI to Neon `ai` | role `ai_app`, DML on `ai` only | The AI owns its data ([ADR-066](../../decisions/ADR-066.md)). The role cannot touch `public` | ownership |
| NestJS to Neon `public` | existing Prisma role, no grants on `ai` | Core stays the authority on users, places and areas | ownership |
| FastAPI to Redis | `redis://redis:6379/0` | Event buffer, cancel keys, counters. All keys have TTLs. Losing Redis loses resumability only, not conversations | failure |
| FastAPI to provider | HTTPS with provider key | The only outbound call that costs money and can be slow. It is wrapped in timeouts, a circuit breaker and a fallback | cost, failure |
| nginx to `/internal/` | host nginx returns 404 | The internal tool routes are never reachable from the internet, even with a stolen token | trust |
| Process boundary AI vs API | separate containers | A Python crash, a memory leak or a stuck model call can't take down `/places/*` | failure |

### 4.1 Trust boundaries

1. **Untrusted:** the device, every user message, every business-written
   field returned by a tool (names, offerings, notes), every model output.
2. **Trusted after verification:** the user's JWT (verified by NestJS), the
   assertion (verified by FastAPI), the tool token (verified by NestJS).
3. **Trusted by construction:** the compose network. It is still not used as
   proof of identity. Every internal call carries a signed token.

Model output is never an authority. The model proposes tool calls. FastAPI
validates them against the tool schema and the policy engine. NestJS
validates them again and applies final authorisation. See
[security-and-permissions.md](./security-and-permissions.md).

### 4.2 Ownership

| Data or decision | Owner |
| :--- | :--- |
| Users, sessions, roles, permissions, `ai.use` | NestJS |
| Places, categories, areas, hours, distance | NestJS |
| Conversations, messages, parts, runs, tool executions, context, approvals | FastAPI (`ai` schema) |
| Run state machine, event sequence numbers | FastAPI |
| Whether a user may call a tool | NestJS (`InternalAiGuard`) |
| Which tool to call next, and when to stop | FastAPI (the agent) |
| Distances shown to the user | NestJS only. FastAPI never computes a distance |
| Saved places | the device (`useSavedStore`) |

## 5. Internal and public APIs [PROPOSED]

| Surface | Routes | Caller | Guarded by | Reachable from internet |
| :--- | :--- | :--- | :--- | :--- |
| Public `/ai/*` | [README public routes](./README.md#public-routes-nestjs-mobile-facing) | Expo app | `AiEnabledGuard`, `JwtAuthGuard`, `PermissionGuard` (`ai.use`), `aud=app` | yes, through nginx |
| Internal `/internal/ai-tools/*` | [README tool routes](./README.md#internal-tool-routes-nestjs-fastapi-facing-only) | FastAPI | `AiEnabledGuard`, `InternalAiGuard` | no, nginx 404 |
| FastAPI `/v1/*` | [README FastAPI API](./README.md#fastapi-internal-api-called-only-by-nestjs) | NestJS | assertion verification dependency | no, no port mapping |
| FastAPI `/healthz`, `/readyz` | liveness, readiness | Docker, NestJS `/health` | none, no data | no |

Full contracts: [nestjs-api-specification.md](./nestjs-api-specification.md),
[tool-contracts.md](./tool-contracts.md),
[fastapi-service-specification.md](./fastapi-service-specification.md).

## 6. Diagram 2: mobile-to-AI request lifecycle [PROPOSED]

This is `POST /ai/conversations/:conversationId/messages`. The run keeps
going after any disconnect. Resume is diagram 5.

```mermaid
sequenceDiagram
  autonumber
  participant App as Expo app
  participant Nest as NestJS gateway
  participant AI as FastAPI
  participant DB as Neon ai schema
  participant R as Redis
  participant Prov as Provider

  App->>Nest: POST messages with Idempotency-Key and Bearer JWT
  Nest->>Nest: guards, DTO validation, throttle, mint assertion and tool token
  Nest->>AI: POST /v1/conversations/id/runs with assertion
  AI->>AI: verify assertion, scope by sub
  AI->>DB: insert user message and run row as queued
  AI->>R: check and increment active run counters
  AI-->>Nest: 200 text/event-stream
  Nest-->>App: 200 text/event-stream
  AI->>R: XADD run.started
  AI->>Prov: intent, plan, answer calls
  AI->>Nest: tool calls with tool token, see diagram 3
  AI->>R: XADD agent.thinking, tool.started, tool.completed, message.delta
  R-->>AI: events tailed by the SSE endpoint
  AI-->>Nest: SSE events
  Nest-->>App: SSE events relayed without buffering
  AI->>DB: persist final parts, usage, run state completed
  AI->>R: XADD run.completed, set TTL 900 s
  AI-->>Nest: stream ends
  Nest-->>App: stream ends
```

Notes:

- NestJS opens the SSE response to the app only after FastAPI answers 200.
  A pre-run error (rate limit, active run, idempotency conflict) comes back
  as a normal JSON error with its `code`. This is a documented contract:
  [streaming-protocol.md](./streaming-protocol.md).
- The run row exists before the first event, so a crash after step 5 is
  found by the startup sweep and marked `interrupted`.

## 7. Diagram 3: tool execution lifecycle [PROPOSED]

One tool call, from the model's request to the result in the agent state.

```mermaid
sequenceDiagram
  autonumber
  participant Ag as Agent loop
  participant Pol as PolicyEngine
  participant Ex as ToolExecutor
  participant Nest as NestJS InternalAiGuard
  participant Svc as Core service
  participant DB as Neon ai schema

  Ag->>Pol: check tool name, arguments, budget, run state
  Pol-->>Ag: allow or deny with reason
  Ag->>Ex: execute ToolCall
  Ex->>Ex: validate arguments with the tool input model
  Ex->>DB: insert tool_executions row as started
  Ex->>Nest: POST /internal/ai-tools/name with tool token and X-AI-Run-Id
  Nest->>Nest: verify token, tool in list, user exists, per run rate limit
  Nest->>Nest: validate body, apply public read rules
  Nest->>Svc: call existing read service
  Svc-->>Nest: public fields only
  Nest-->>Ex: data with distances in km
  Ex->>Ex: validate output model, truncate, mark untrusted
  Ex->>DB: update tool_executions with status and latency
  Ex-->>Ag: ToolResult
```

If a step fails:

| Failure | Where it is caught | Result |
| :--- | :--- | :--- |
| Policy deny | step 2 | No call is made. The agent gets a `denied` result and replans |
| Invalid arguments | step 4 | `invalid_arguments`, no HTTP call, the agent is told which field |
| 401 or 403 from NestJS | step 8 | `unauthorized`, not retried. The run ends with `run.failed` (`tool_auth`) |
| Timeout, 429, 5xx, connection error | step 8 | Retried up to `AI_TOOL_MAX_RETRIES` with backoff (see [agent-runtime.md](./agent-runtime.md)) |
| Output fails the model | step 12 | `invalid_output`, logged as a contract bug, not retried |

Error type names are defined in [tool-contracts.md](./tool-contracts.md).

## 8. Diagram 4: authentication and authorisation flow [PROPOSED]

```mermaid
sequenceDiagram
  autonumber
  participant App as Expo app
  participant G as AiEnabledGuard
  participant J as JwtAuthGuard
  participant P as PermissionGuard
  participant C as AiController
  participant F as FastAPI verify dependency
  participant S as FastAPI repositories
  participant T as InternalAiGuard

  App->>G: request with Bearer JWT
  G-->>App: 404 if AI is off
  G->>J: continue
  J->>J: verify HS256, re-check session and role
  J-->>App: 401 if invalid
  J->>P: continue
  P->>P: role has ai.use
  P-->>App: 403 if not
  P->>C: continue
  C->>C: require aud equals app
  C-->>App: 403 AI_AUDIENCE_NOT_ALLOWED otherwise
  C->>C: mint assertion with sub, sid, locale, rid, jti, exp 60 s
  C->>C: mint tool token with run, conv, tools, exp
  C->>F: call /v1 with assertion
  F->>F: verify signature, iss, aud, exp, jti not replayed
  F-->>C: 401 if invalid
  F->>S: every query filtered by user_id equals sub
  S-->>F: 404 if the row belongs to another user
  F->>T: tool call with tool token
  T->>T: verify token, tool in list, user exists and not deleted
  T-->>F: 401, 403 or 404 on failure
```

Rules this flow enforces:

1. Identity is `req.user.sub` from the verified JWT. A conversation id or
   run id never proves ownership.
2. FastAPI scopes every query by the assertion's `sub`. Another user's row
   is a 404, never a 403, so ids can't be probed.
3. The tool token lists the tools the run may call. The model can't add one.
4. NestJS re-checks that the user still exists at every tool call, so a
   deleted account stops a running run at its next tool call.

Details and the permission matrix: [security-and-permissions.md](./security-and-permissions.md).

## 9. Diagram 5: streaming lifecycle, disconnect and resume [PROPOSED]

The run is decoupled from the connection. The client reconstructs the
workspace from the events and, after a drop, re-attaches with a cursor.

```mermaid
sequenceDiagram
  autonumber
  participant App as Expo app
  participant Nest as NestJS proxy
  participant AI as FastAPI SSE endpoint
  participant Run as Run task
  participant R as Redis stream

  App->>Nest: POST messages
  Nest->>AI: POST runs
  AI->>Run: start asyncio task
  Run->>R: XADD seq 1 run.started
  AI->>R: tail from start
  R-->>App: events 1 to 4 through the proxy
  Note over App,Nest: network drops
  Nest->>AI: close upstream request
  Note over Run,R: the run continues, events keep going to Redis
  Run->>R: XADD seq 5 to 9
  App->>Nest: GET runs id events with Last-Event-ID runId and 4
  Nest->>AI: GET /v1/runs/id/events with after 4
  AI->>R: read after 4
  R-->>App: events 5 to 9 replayed, then live
  Run->>R: XADD run.completed, set TTL 900 s
  R-->>App: run.completed
  Note over App,AI: after 15 minutes the buffer is gone
  App->>Nest: GET runs id events with an old cursor
  Nest-->>App: 410 AI_CURSOR_EXPIRED, client reads the persisted message
```

Rules (from the [README streaming section](./README.md#streaming)):

- `id:` is `<runId>:<seq>`, gapless. The client ignores any `seq` it has
  already applied (duplicate prevention).
- A heartbeat every 15 s keeps proxies from closing an idle stream.
- If the run has already reached a terminal state and the buffer expired,
  the client reads the final message with `GET /ai/conversations/:id`.
- A run in `interrupted` is never continued. The client sends the message
  again with a new `Idempotency-Key`.

The nginx change that makes this work (`proxy_buffering off`, a long
`proxy_read_timeout` for the stream routes) is a [CHANGE] listed in
[infrastructure-and-deployment.md](./infrastructure-and-deployment.md).

## 10. Diagram 6: failure and recovery [PROPOSED]

```mermaid
flowchart TD
  START["Failure detected"] --> WHICH{"Which part failed"}

  WHICH -->|"FastAPI down or not ready"| F1["NestJS AiGateway connect timeout"]
  F1 --> F1A["Return 503 AI_UNAVAILABLE"]
  F1A --> F1B["GET /health reports ai false"]
  F1B --> F1C["App hides AI entry points, core screens unchanged"]

  WHICH -->|"Provider error or timeout"| P1["Retry if retryable, then circuit breaker"]
  P1 --> P2{"Fallback provider healthy"}
  P2 -->|"yes"| P3["Route the call to the fallback"]
  P2 -->|"no"| P4["Run fails with run.failed reason provider_unavailable"]

  WHICH -->|"Tool call fails"| T1{"Retryable"}
  T1 -->|"yes"| T2["Backoff with jitter, retry up to 2 times"]
  T2 --> T3{"Still failing"}
  T3 -->|"no"| T6["Continue the loop"]
  T3 -->|"yes"| T4["Mark the step failed, replan or answer with partial results"]
  T1 -->|"no"| T4

  WHICH -->|"Redis down"| R1["readyz fails, new runs refused with 503"]
  R1 --> R2["Runs in flight lose resumability only"]
  R2 --> R3["Run persists its final message to Postgres"]

  WHICH -->|"Neon ai schema unreachable"| D1["readyz fails, new runs refused"]
  D1 --> D2["Running runs end as failed reason persistence"]

  WHICH -->|"Service restarts"| S1["Startup sweep"]
  S1 --> S2["Runs in queued or running are marked interrupted"]
  S2 --> S3["Client sees interrupted and may send the message again"]

  WHICH -->|"Client disconnects"| C1["Run continues"]
  C1 --> C2["Client resumes with a cursor, or reads the saved message"]
```

### 10.1 Failure boundaries [PROPOSED]

| If this fails | These must keep working | These degrade |
| :--- | :--- | :--- |
| FastAPI container | All `/places/*`, `/categories`, `/areas`, auth, `/usage/*`, the whole app except the AI screens. `GET /health` stays `status: 'ok'` | `/ai/*` answers 503 `AI_UNAVAILABLE`. `/health` reports `ai: false` |
| Redis | Core API, and AI reads of old conversations | New runs refused. Resume unavailable |
| Provider | Core API, tools, history | New runs fail or use the fallback |
| `ai` schema or role | Core API | AI only |
| Neon (whole) | Nothing. Same as today | Same as today: `/health` answers 503 `db_unreachable` |
| `AI=off` | Everything | `/ai/*` and `/internal/ai-tools/*` answer 404. `/health` reports `ai: false`. The app shows no AI entry point |

The `/health` rule: **[CHANGE]** `health.controller.ts` adds an `ai` field
(next to `onlineClaims` and `riders`). Its value is the flag, and, when the
flag is on, the result of a cached (5 s) FastAPI `/readyz` probe. The probe
failing sets `ai: false`. It never changes `status` and never makes the
endpoint return 503. The existing `SELECT 1` check stays the only thing
that decides `status`.

## 11. Diagram 7: deployment topology [PROPOSED]

```mermaid
flowchart TB
  subgraph Internet["Internet"]
    MOB["Mobile app"]
  end

  subgraph VPS["VPS"]
    HN["Host nginx 443<br/>api.hawaleak.com<br/>blocks /internal/"]

    subgraph DC["Docker Compose project hawaleak"]
      API["api 4700<br/>bound to 127.0.0.1"]
      AI["ai 4710<br/>expose only"]
      RD["redis 6379<br/>expose only"]
      WL["web-landing 4701"]
      WA["web-admin 4702"]
      BK["postgres-backup"]
    end
  end

  subgraph Ext["External services"]
    NEON[("Neon Postgres<br/>public and ai schemas")]
    PRV["Model provider"]
  end

  MOB -->|"HTTPS"| HN
  HN --> API
  HN --> WL
  HN --> WA
  API -->|"http://ai:4710"| AI
  AI -->|"http://api:4700"| API
  AI --> RD
  API --> NEON
  AI --> NEON
  AI --> PRV
  BK --> NEON
```

What is proposed to change on the VPS is in
[infrastructure-and-deployment.md](./infrastructure-and-deployment.md):
two new Compose services (`ai`, `redis`), one `ai-migrate` one-shot, one
nginx rule. No Kubernetes, no Kafka, no second database server.

Single instance of each service. There is no horizontal scale-out in v1,
because the run registry is in process (see
[fastapi-service-specification.md](./fastapi-service-specification.md)).

## 12. Responsibility matrix (B) [PROPOSED]

### 12.1 NestJS

| Responsibility | What NestJS does | Must NOT |
| :--- | :--- | :--- |
| Auth and JWT | Verifies the access JWT, re-checks session and role (`JwtStrategy`). Requires `aud=app` | Pass the user's JWT, refresh token or password data to FastAPI |
| Identity | Sets `sub`, `sid`, `locale` in the assertion from the verified JWT | Accept a user id from the request body or from FastAPI |
| Authorisation | `ai.use` through `PermissionGuard`. Conversation ownership is checked by FastAPI scoping, plus a defensive check on the id format | Treat a conversation id or run id as proof of ownership |
| Core business logic | Owns places, areas, categories, hours, claims | Move this logic into the AI module or into FastAPI |
| Business and product search | `places.search` wraps `PlacesDiscoveryService.browse`. Product matches come through `offerings` and menu item names inside it (catalog is [FUTURE]) | Return hidden, draft or internal fields, or the menu item names that `browse` already withholds |
| Category search | `categories.list` wraps `GET /categories` | Let the model invent category slugs. FastAPI must use slugs from this tool |
| Location and distance | Computes `distanceKm` (haversine or PostGIS), rounded to 0.1, straight-line | Trust a distance sent by FastAPI or the model |
| Internal AI tool APIs | `/internal/ai-tools/*` with `InternalAiGuard`, validated DTOs, per-run rate limit, public read paths only | Expose a write, raw SQL, a generic proxy or an arbitrary URL fetch |
| Action validation | In v1 actions are client-side proposals, so nothing to validate server-side. Future server actions: validate and authorise every one | Execute a sensitive action because the model said it was approved |
| Final authorisation | Decides again on every internal call, whatever FastAPI's policy engine said | Rely on FastAPI's policy result as the only check |
| Streaming gateway | Proxies SSE in real time, with no buffering of the whole response. Forwards `X-Request-Id`, `traceparent`, `Last-Event-ID` | Parse, rewrite, reorder or store the events. Hold the run open (a disconnect must not cancel the run) |
| Feature flag, throttles | `AI` flag guard, message length, per-minute throttle, `Idempotency-Key` required | Let a flag-off request reach FastAPI |
| Account deletion | Calls FastAPI `DELETE /v1/users/{userId}/data` inside the ADR-062 flow | Delete the account and skip the AI data call silently. A failed call must be retried and surfaced to ops |
| Health | Reports `ai` in `/health` with a short cached probe | Let the AI probe change `status` or slow `/health` (probe timeout 500 ms) |

### 12.2 FastAPI

| Responsibility | What FastAPI does | Must NOT |
| :--- | :--- | :--- |
| Agent runtime | Runs the bounded loop: understand, plan, execute, evaluate, replan, respond | Run without budgets and a deadline |
| Planning | Builds a plan of tool calls from the intent and context | Show the plan or any reasoning to the user |
| Orchestration | Runs tool calls in parallel, bounded by `AI_MAX_PARALLEL_TOOLS` | Exceed `AI_MAX_TOOL_CALLS` or `AI_MAX_PLANNING_ITERATIONS` |
| Tool registry | Holds each tool's name, schemas, timeout, retry rule | Register a tool that has no NestJS endpoint, or one that writes in v1 |
| Tool execution coordination | Validates arguments, calls NestJS with the tool token, validates and truncates output | Call any URL other than `AI_API_BASE_URL/internal/ai-tools/*`. Open a database connection to core tables |
| Policy engine | Checks tool allow-list, budgets, run state, medicine rule before and after each step | Decide that a sensitive action is authorised |
| Context management | Builds the model input from history, summary and location context within token budgets | Store precise coordinates longer than the run needs (see [location-and-search.md](./location-and-search.md)) |
| Conversation persistence | Owns `ai.*`. Persists messages, parts, runs, tool executions | Write to `public` or reference `public."User"` by foreign key |
| Run lifecycle | State machine, idempotency, startup sweep, cancellation, graceful shutdown | Continue a run after an `interrupted` mark |
| Provider routing | Picks provider and model per task, with fallback and circuit breaker | Hard-code a vendor in the runtime. Log prompts or message text |
| Structured responses | Produces typed parts (`place_cards`, `clarification`, `notice`, ...) | Put place data in a part that didn't come from a tool result. Invent places, hours, prices, distances or availability |
| Token and cost tracking | Records usage per call and per run in micros. Enforces run and daily budgets | Report a cost as measured when it is estimated |
| Identity | Trusts only the verified assertion | Accept a user id from a body, header or the model |
| Secrets | Holds `AI_SERVICE_SECRET`, provider keys, `ai_app` credentials | Hold `DATABASE_URL`, `JWT_SECRET` or any core credential |

### 12.3 What the Expo app must NOT do [PROPOSED]

| Must NOT | Why |
| :--- | :--- |
| Call FastAPI, any `/internal/*` route or any provider directly | One public surface (ADR-064). The provider key would leak |
| Hold a provider key, an assertion secret or a tool token | Secrets stay server-side |
| Show AI entry points when `/health` says `ai: false`, or when signed out | [README flag](./README.md#feature-flag), ADR-074 |
| Render text from a part as markup that can run code or open links by itself | Business-written text is untrusted ([security-and-permissions.md](./security-and-permissions.md)) |
| Compute or "fix" a distance, an open status or an availability | Only NestJS produces them. `unknown` is never shown as available |
| Run an action the server did not return as an `action_proposal` | The agent only proposes. The user's tap runs it |
| Treat a missing event as success | The app reads the final state from the persisted message when the stream ends without `run.completed` or `run.failed` |
| Keep a location after the run | Location is foreground-only (ADR-071) |
| Show reasoning or chain of thought | Only status keys are sent. The app translates keys with `@hawaleak/i18n` |

## 13. Cross-document map [PROPOSED]

| Topic | Document |
| :--- | :--- |
| `ai` tables and roles | [database-design.md](./database-design.md) |
| Public routes, DTOs, `AiGateway` | [nestjs-api-specification.md](./nestjs-api-specification.md) |
| FastAPI modules and run lifecycle | [fastapi-service-specification.md](./fastapi-service-specification.md) |
| Agent loop, budgets, providers | [agent-runtime.md](./agent-runtime.md) |
| Tool schemas | [tool-contracts.md](./tool-contracts.md) |
| Trust, injection, abuse | [security-and-permissions.md](./security-and-permissions.md) |
| SSE events and resume | [streaming-protocol.md](./streaming-protocol.md) |
| Compose, secrets, deploy order, observability | [infrastructure-and-deployment.md](./infrastructure-and-deployment.md) |
| ADR index and trade-offs | [architecture-decisions.md](./architecture-decisions.md) |
