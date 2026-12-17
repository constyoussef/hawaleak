# FastAPI service specification (E)

Status: **[PROPOSED]**, specification 2026-12-16. `services/ai/` does not
exist. There is no Python in the repo today (`.github/workflows/ci.yml` has
no Python job). Names, routes, states, limits and env vars are from the
[README canonical core](./README.md). The tool schemas are in
[tool-contracts.md](./tool-contracts.md), the loop in
[agent-runtime.md](./agent-runtime.md), the tables in
[database-design.md](./database-design.md), the events in
[streaming-protocol.md](./streaming-protocol.md).

## 0. Phase 1 as built [EXISTING] and changes to this document

Built in `services/ai/` (2026-12-16): `app/main.py` (`create_app(settings, container_factory)`), `app/config.py`, `app/container.py`, `app/contracts/{base,errors,health}.py`, `app/core/auth.py`, `app/core/logging.py`, `app/api/{deps,errors,health,middleware}.py`, `app/persistence/db.py`, `app/observability/hooks.py` (no-op Sentry and OpenTelemetry: their packages are not dependencies yet; setting the env vars only logs a warning). Not built (later phases): everything else in the tree below.

Differences from the text below:

| Spec said | Built |
| :--- | :--- |
| `app/settings.py` | `app/config.py` |
| `app/db/engine.py`, `app/db/base.py` | `app/persistence/db.py` (engine, `metadata` with the naming convention, `to_async_url`) |
| `AI_PROVIDER_PRIMARY` required | defaults to `fake` (no provider code in Phase 1) |
| `Settings` as in section 5 | adds `AI_MAX_GLOBAL_DAILY_COST_MICROS`, `AI_LOG_LEVEL`; `AI_SERVICE_SECRET` must be at least 32 chars; `AI_TOOLS_SECRET` must differ from it |
| `verify_assertion(token, secret, *, now)` | `verify_assertion(token, secret)`; reasons are stable strings logged only; also rejects `exp - iat > 120` and a bad `locale` |
| replay `jti` TTL 120 s (6.1) | 70 s, as `security-and-permissions.md` 3.3 |
| `ContractModel` in `app/contracts/base.py` | as specified; error envelope in `contracts/errors.py` |
| Starlette 404/405 | also use the envelope, code `AI_INVALID_REQUEST` |
| `/readyz` 200 body | `{ "db", "redis", "accepting" }`; each probe has a 2 s timeout |
| `build_container` opens connections | engine and Redis connect lazily, so `/healthz` answers with Neon or Redis down |
| `lifespan` runs `sweep_stale()` | Phase 4: runs before `accepting` (retried until the database answers) |
| Redis pool | `max_connections=40`, 2 s socket timeouts, `decode_responses=True` |
| Postgres 18 service in CI (section 12) | Phase 1 tests need no database (stubbed engine, `fakeredis`). Phase 2 adds `tests/integration/` (Postgres 18 and Redis 7), skipped unless `AI_TEST_DATABASE_URL`, `AI_TEST_MIGRATION_URL` and `AI_TEST_REDIS_URL` are set; the CI job does not set them yet, so CI stays network-free [OPEN: add Postgres and Redis services to the `test-ai-service` job] |

### 0.1 Phase 2 as built [EXISTING] (2026-12-16) and its deviations

Built (no app data, no NestJS tools, no HTTP run routes: those are Phases 3 and 4): `app/providers/{base,pricing,fake,router,factory}.py` and `app/providers/adapters/openai.py`; `app/runtime/{states,idempotency,policy,planner,agent,executor,orchestrator,prompts,factory}.py`; `app/tools/{registry,executor}.py`; `app/core/{limits,budget,cancel,circuit,events,run_context,errors,ids}.py`; `app/contracts/{tools,runs,events}.py`; `app/persistence/{models,records,repositories,memory,redis_store}.py`; migration `0002_runtime_tables`. New dependencies (exact pins): `httpx` 0.29.0 (moved from dev to runtime), `uuid-utils` 1.3.0 (uuidv7), dev `hypothesis` 6.177.0.

| Spec said | Built | Why |
| :--- | :--- | :--- |
| `app/orchestrator/` and `app/agents/` | `app/runtime/` (the roadmap's name): `orchestrator.py` is `RunManager`, `executor.py` is `RunExecutor`, `agent.py` is the loop, `planner.py` the model step | The roadmap names `runtime/` for Phase 2; one package is easier to review |
| `app/policies/engine.py` | `app/runtime/policy.py` | same |
| `app/core/limits.py` holds `RunBudget`, `Deadline` | as specified; adds `RunLimits` (frozen config of one run) | |
| Prices and tiers in `services/ai/config/models.toml` | Environment: `AI_MODEL_SMALL/LARGE/FALLBACK`, `AI_MODEL_PRICES` (JSON), `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AI_PROVIDER_TIMEOUT_S` | The founder asked for config in env, and the deploy already ships one env file. A model without a price stops start-up. Prices older than 90 days log a warning (`as_of`) |
| `AI_PROVIDER_<NAME>_API_KEY` | `OPENAI_API_KEY` | One vendor; the vendor's own name |
| `ToolCall.name: ToolName` (closed Literal) | `str`, checked by the registry | Fake tools in tests; Phase 3 adds real names without touching the model |
| `ToolSpec` pydantic Generic; read-only needs `endpoint` | frozen dataclass; read-only needs `endpoint` **or** an in-process `handler` | Tests need handlers; `endpoint` is Phase 3 |
| `ChatRequest.temperature` default 0.2 | `None` (vendor default), sent only when set | Some models reject a non-default temperature (unverified per model) |
| `ChatRequest` has no task | adds `task` (never sent to a vendor) | The fake provider matches scripts by task |
| `Usage` | adds `estimated: bool` | A vendor without counts is estimated and flagged, never shown as measured |
| `PolicyDecision.reason` list | adds `budget_iterations` | The list had no reason for the iteration limit |
| Daily cap crossed mid-run: the run may finish | The cap is **enforced per model call**: each call reserves its estimated cost against the user and global counters first, and a refused reservation ends the run with `cost_budget` | The founder's $5 per month must not be exceeded; concurrent runs cannot overshoot |
| Circuit breaker: 5 consecutive failures or 50% of 10 in 60 s | 5 consecutive failures, 30 s open, one probe (half-open) | The windowed rule needs call volume the service will not have at $5 per month |
| Admission step 6: a run waits `queued` for a slot up to 5 s | The wait happens before the run row is written, then `AI_TOO_MANY_ACTIVE_RUNS` | A queued row that may never run would hold the conversation's one active-run slot |
| `tool_executions` row `started` then updated | One row written when an attempt ends (never `started`) | One write per attempt; a run lost mid-tool leaves no row for it |
| Streaming used for the answer text | The answer after a limit uses `router.stream`; a plain model answer (no tool call) is emitted from the planner reply as `message.delta` chunks | One model call, no second call to re-stream the same text |
| Phases `understanding` and `retrieving_context` | Not emitted in Phase 2 (no intent call, no context) | They arrive in Phase 3 |
| `RunStatusOut` and idempotent replay of the stream | `RunManager.start` returns `StartedRun(run, existing)`; the SSE replay is Phase 4 | |
| Final answer text persisted as a `message_parts` row | Not persisted (the table is Phase 4). The text is emitted as `message.delta` events and the assistant message row is marked `complete`, `partial` or `failed` | `message_parts` is created with its API in Phase 4 |
| `/readyz` shows breaker state | Not wired (no run route yet) | Phase 4 |

Budget (founder decision 2026-12-16): OpenAI, $5 per month in total. Defaults `AI_MAX_GLOBAL_DAILY_COST_MICROS=160000`, `AI_MAX_USER_DAILY_COST_MICROS=50000`, `AI_MAX_RUN_COST_MICROS=10000`. Enforcement: admission fails fast with `AI_BUDGET_EXCEEDED` when a daily counter is at its cap, before any provider call. Every model call then reserves an upper-bound estimate (input at 1 token per 2 characters, output at the capped `max_output_tokens`) with `INCRBY` on the user and global Redis counters and takes it back if the new total is over, so concurrent runs cannot overshoot. After the call the estimate is replaced by the actual cost from provider usage (a refund in the normal case). A call that timed out or was cancelled keeps its estimate (it may have been billed); a clean rejection (429, 5xx, 4xx) is refunded. The output cap of each call is shrunk to what the run budget can pay for, and the tier drops from large to small when large does not fit. UTC days; counters live two days.

### 0.2 Phase 3 as built [EXISTING] (2026-12-16) and its deviations

Built: `app/tools/{schemas,client,discovery,untrusted}.py`; `app/runtime/{intent,search,response,discovery,medicine,texts,outcome}.py`; `app/contracts/{location,parts}.py`; `RunContext.location`; `AI_ANSWER_WITH_MODEL`. No new dependency.

| Spec said | Built | Why |
| :--- | :--- | :--- |
| `app/agents/` (`models.py`, `runtime.py`) | `app/runtime/` (see 0.1) | |
| `ToolErrorType` upper-case `TOOL_*` | Lower-case Phase 2 names; the client maps the codes ([tool-contracts.md § 16](./tool-contracts.md#16-as-built-the-python-side-2026-12-16)) | |
| `app/tools/spec.py`, `untrusted.py` | `registry.py` (Phase 2) and `untrusted.py` | |
| `AgentState` pydantic with candidates | `AgentState` (policy) gains `medicine` and `medicine_terms`; candidates and the radius live in `SearchState` (`search.py`) | The policy needs no candidate data |
| `PolicyEngine.check_response` | Kept, and `evaluate_text` and `guard_parts` added | Callers need to know that a text was replaced |
| `RunInput` has no location | `RunInput.location` (dict) parsed by `parse_location` into `RunContext.location`; a body that does not parse is `none` | NestJS validates it first |
| Iteration 1 plan by the large model; phrasings by a model call | Deterministic plan, phrasings from the intent call | Budget; see [agent-runtime.md § 11](./agent-runtime.md#11-phase-3-as-built-existing-2026-12-16) |
| `AgentOutcome` in `agent.py` | `runtime/outcome.py`, with `parts` | Shared with the pipeline |
| Parts persisted and sent | Returned only | Phase 4 |

### 0.3 Phase 4 as built [EXISTING] (2026-12-17) and its deviations

Built: `app/api/v1/{conversations,runs,users,sse}.py` (all `/v1/*` routes), `app/streaming/tail.py` (the one Redis reader behind both the live stream and resume), `app/runtime/conversations.py` (use cases, list cursor), `app/runtime/titles.py`, `app/persistence/parts.py`, `app/core/tombstone.py`, `app/contracts/{conversations,export}.py`, the lifespan sweep and shutdown, migration `0003_conversation_tables` (`message_parts`, `conversation_context`, `action_approvals`; no explicit grants: `roles.sql` default privileges give `ai_app` DML only), and `contracts/schema.json` (the JSON Schema of every wire model; `uv run python -m app.contracts.export`, `--check` for CI; a pytest fails when it is stale). No new dependency.

| Spec said | Built | Why |
| :--- | :--- | :--- |
| `ConversationOut` without `titleSource`, `messageCount`; `title` max 120; `last_message_at` nullable | Follows nestjs-api-specification.md 4: adds `titleSource`, `messageCount`; `title` 1 to 80; `lastMessageAt` never null | The column and the app type win (database-design.md 4.1) |
| `RunStatusOut` with `run_id`, `cost_micros` | The `AiRunStatus` shape (`id`, `phase`, `createdAt`, `deadlineAt`, `userMessageId`, `assistantMessageId`, `lastEventSeq`, `usage{...}`), **no cost** | The app never sees money |
| `ConversationDetail` = conversation + messages | `{conversation, messages, hasMoreBefore}`; parts use the same `UserPart` envelope as `workspace.updated` (`partId`, `messageId`, `type`, `schemaVersion`, `payload`, `createdAt`) | One reducer reads live events and history; differs from the draft `AiMessagePart` of the NestJS spec |
| Code for a malformed cursor | New `AI_CURSOR_INVALID` 400 (list cursor, `beforeMessageId`, `Last-Event-ID` of another run) | Not an expired cursor |
| User deleted | New internal `AI_USER_DELETED` 403 for 24 h after `DELETE /v1/users/{id}/data?accountDeleted=true` | database-design.md 9 step 5a |
| One route for delete-all and account deletion | Same route. `?accountDeleted=true` also sets the tombstone and removes the user's cost counters; without it (what NestJS sends today) the tombstone is not set and cost counters are kept, so delete-all cannot reset the daily cap | The two cases differ and the route cannot tell them apart otherwise |
| Stream entry ids | `XADD <seq>-0`, per-run lock around INCR and XADD (parallel tools); initial safety TTL (deadline + buffer + 60 s) on the first event | Exact `XREAD` cursors; no key without an expiry |
| Replay of an existing run whose buffer expired: "sends persisted final events" | 410 `AI_CURSOR_EXPIRED` (streaming-protocol.md 11.3 rule 9) | The client recovers from history |
| Heartbeat | A dedicated Redis pool for tails (`XREAD BLOCK` in 1 s slices, or the heartbeat interval if shorter); `AI_SSE_HEARTBEAT_S` (default 15) so tests can lower it | Socket timeout is 2 s |
| Tail end | Ends after the terminal event; if the run is terminal in the database and no event comes for 1.5 s, it ends too | Redis lost the terminal event |
| `message.delta` ordinal | Now 0, 1, 2 ... per part (Phase 2/3 sent 0 for every chunk) | Streaming-protocol.md 6.5 |
| Parts of a run | Persisted in the same transaction as the terminal state, then announced with `workspace.updated` `upsert_part`, then the terminal event. A failed or interrupted run stores an `error` part; a cancelled run stores none | Streaming 7 and 6.9 |
| `set_layout`, `approval.required`, `remove_part` | Modelled in the contract, never emitted in v1 | |
| `/readyz` shows breaker state | Still not wired | Not needed by NestJS |
| `conversation_context` | Written at admission (mode, area slug, point rounded to 3 decimals, locale); nothing reads it yet. An hourly job clears coordinates older than 24 h | database-design.md 4.6 |
| Retry-After | 429 answers carry `Retry-After` (5 s for the active-run limit, else seconds to UTC midnight) | NestJS passes it on |

Time to first event is logged once per stream as `event: sse.first_event`, field `ttfeMs` (first real event, from the request arriving).

## 1. Stack [PROPOSED]

| Item | Choice | Reason |
| :--- | :--- | :--- |
| Language | Python 3.12 | Current, fast asyncio, `asyncio.TaskGroup` and `ExceptionGroup` are in the standard library |
| Package manager | `uv` with `pyproject.toml` and `uv.lock` | One lockfile, fast, reproducible. The service sits outside the pnpm workspace ([README layout](./README.md#repository-layout)) |
| Lint and format | `ruff` | One tool |
| Types | `mypy --strict` | Matches the "strict TypeScript, no `any`" rule on the other side |
| Tests | `pytest`, `pytest-asyncio`, `respx` (httpx mocks), `fakeredis` | See [testing-and-evaluation.md](./testing-and-evaluation.md) |
| Server | `uvicorn`, **one worker process** | See [section 9](#9-single-worker-process-and-why-proposed) |

Runtime dependencies. **Chosen 2026-12-16 [EXISTING]** and pinned exactly in `services/ai/pyproject.toml` and `uv.lock`: fastapi 0.168.1, uvicorn 0.58.0, pydantic 2.14.4, pydantic-settings 2.16.4, sqlalchemy 2.1.10, asyncpg 0.32.0, alembic 1.20.1, redis 8.2.1, pyjwt 2.15.1; dev: ruff 0.17.7, mypy 2.5.0, pytest 9.2.0, pytest-asyncio 1.5.0, respx 0.23.1, fakeredis 2.41.0, httpx 0.29.0. `httpx` and the OpenTelemetry and Sentry packages are listed below but only `httpx` (dev) is installed yet; they arrive with the phase that uses them.

| Package | Used for |
| :--- | :--- |
| `fastapi` | HTTP layer, dependency injection with `Depends` |
| `uvicorn[standard]` | ASGI server |
| `pydantic` (v2) | All contracts and models |
| `pydantic-settings` | Settings from env |
| `sqlalchemy[asyncio]` (2.x) | ORM and Core on the `ai` schema |
| `asyncpg` | Async Postgres driver |
| `alembic` | Migrations for `ai` only |
| `httpx` | NestJS tool calls and provider HTTP |
| `redis` (redis-py, `redis.asyncio`) | Event stream, counters, cancel keys |
| `pyjwt` | Verify the assertion, read the tool token's `exp` |
| `opentelemetry-api`, `opentelemetry-sdk`, `opentelemetry-exporter-otlp-proto-http`, `opentelemetry-instrumentation-fastapi`, `-httpx`, `-sqlalchemy`, `-redis` | Optional tracing. Off when `OTEL_EXPORTER_OTLP_ENDPOINT` is unset |
| `sentry-sdk[fastapi]` | Error reporting with PII scrubbing |

Logging uses the **standard library `logging` with a small JSON
formatter**, not `structlog`. Reason: the service needs one line of JSON per
event with a fixed set of context fields. `contextvars` plus a `logging.Filter`
does that in about 40 lines, adds no dependency, and every library already
logs through `logging`. Reconsider if the log code grows past that.

Provider SDKs are **not** listed. Provider adapters talk HTTP through `httpx`
behind the `ProviderAdapter` Protocol, so adding a vendor SDK is a per-adapter
choice made when providers are picked ([README open question 2](./README.md#open-questions)).

No LangGraph, LlamaIndex, Celery, Kafka or vector database (ADR-073).

## 2. Package tree [PROPOSED]

```text
services/ai/
  pyproject.toml
  uv.lock
  Dockerfile
  alembic.ini
  migrations/                 # Alembic, ai schema only
    env.py
    versions/
  app/
    main.py                   # create_app(), lifespan, router mounting
    settings.py               # Settings (pydantic-settings)
    container.py              # Container dataclass, build_container()
    api/
      deps.py                 # Depends providers: container, Principal, db session
      errors.py               # AiError, exception handlers, error body
      health.py               # /healthz, /readyz
      v1/
        conversations.py
        runs.py
        users.py              # DELETE /v1/users/{userId}/data
        sse.py                # SSE formatting and Redis tailing
    contracts/                # Pydantic models: the public source of truth
      events.py
      parts.py
      conversations.py
      runs.py
      tools.py                # shared ToolCall, ToolResult, error types
      location.py
    core/
      auth.py                 # assertion verification, Principal
      clock.py                # Clock Protocol, SystemClock, FakeClock
      ids.py                  # uuid7()
      logging.py              # JSON formatter, context filter
      limits.py               # RunBudget, Deadline
      retry.py                # backoff with jitter
      circuit.py              # CircuitBreaker
    orchestrator/
      run_manager.py          # RunManager, registry of asyncio tasks
      run_executor.py         # RunExecutor: one run, start to end
      state.py                # RunState machine, transitions
      sweep.py                # startup sweep
      idempotency.py
    agents/
      runtime.py              # AgentRuntime: the bounded loop
      intent.py               # IntentExtractor
      planner.py              # Planner, Plan, PlanStep
      evaluator.py            # ResultEvaluator
      ranking.py              # Ranker (deterministic)
      expansion.py            # ExpansionPolicy (radius, category, phrasing)
      responder.py            # ResponseBuilder: parts from results
      prompts/                # versioned prompt files, ar and en
    tools/
      registry.py             # ToolRegistry, ToolSpec
      executor.py             # HttpToolExecutor
      client.py               # NestJS HTTP client (httpx), tool token handling
      specs/                  # one module per tool: input and output models
        places_search.py
        places_nearby.py
        places_details.py
        categories_list.py
        areas_resolve.py
    providers/
      base.py                 # ProviderAdapter Protocol, Usage, ChatRequest
      router.py               # ModelRouter
      pricing.py              # PriceTable, cost in micros
      fake.py                 # scripted provider for tests
      adapters/               # one file per real provider, added in Phase 2
    context/
      manager.py              # ContextManager
      location.py             # location context handling
      summary.py              # rolling summary of old turns
    policies/
      engine.py               # PolicyEngine
      rules.py                # allow-list, medicine rule, budgets, injection guards
    conversations/
      service.py              # ConversationService (use cases)
    persistence/
      db.py                   # engine, sessionmaker
      models.py               # SQLAlchemy models, schema="ai"
      repositories.py         # ConversationRepository, RunRepository, ...
      redis_store.py          # RedisEventSink, counters, cancel keys
    observability/
      metrics.py
      tracing.py
      sentry.py
  tests/
    unit/
    integration/
    contract/
    eval/                     # Arabic eval sets, see testing-and-evaluation.md
```

### 2.1 What each module is for

| Module | Responsibility | Depends on | Must NOT |
| :--- | :--- | :--- | :--- |
| `api` | HTTP only: parse, verify, call a service, shape the response. SSE framing | `contracts`, `core`, `conversations`, `orchestrator` | Contain agent logic or SQL |
| `contracts` | Pydantic models for events, parts, DTOs. JSON Schema exported for the CI contract test against `packages/types/src/ai/` | nothing in `app` | Import anything from other modules |
| `core` | Cross-cutting basics: auth verification, clock, ids, logging, budgets, retry, circuit breaker | `contracts` | Know about agents or tools |
| `orchestrator` | Run lifecycle: start, state transitions, tasks, cancel, sweep, idempotency, shutdown | `agents`, `persistence`, `core` | Choose tools or write prompts |
| `agents` | The loop: intent, plan, evaluate, rank, expand, respond | `tools`, `providers`, `context`, `policies` (through Protocols) | Touch HTTP, SQL or Redis directly |
| `tools` | Registry, argument validation, HTTP calls to NestJS, output validation | `contracts`, `core` | Call any URL outside `/internal/ai-tools/*`. Open a core DB connection |
| `providers` | Adapters, model router, pricing, fake provider | `contracts`, `core` | Know about places or tools by name |
| `context` | Builds model input within token limits. Location context rules | `persistence` (through a Protocol) | Call the model except for the summary through `ProviderAdapter` |
| `policies` | Allow, deny, budget, medicine rule. Pure functions over state | `contracts` | Perform I/O |
| `conversations` | Use cases for the `/v1/conversations*` routes: create, list, get, patch, delete | `persistence` | Know about runs beyond reading them |
| `persistence` | SQLAlchemy models, repositories, Redis store | `core`, `contracts` | Hold business rules |
| `observability` | Metrics, tracing setup, Sentry scrubbing | `core` | Be imported by `agents` for logic |

Dependency direction: `api` to `orchestrator` and `conversations` to
`agents` to (`tools`, `providers`, `context`, `policies`) to `core` and
`contracts`. `persistence` is reached only through Protocols defined next to
the code that needs them. `mypy` plus an import-linter rule in CI enforce
this (a `ruff` `TID` banned-import config is enough to start).

The brief's list has no `scheduler` or `queue` module. There is none. Runs
are asyncio tasks inside the process, not jobs on a queue (ADR-068, no Celery).

## 3. Interfaces [PROPOSED]

Interfaces are `typing.Protocol` classes, defined where they are consumed, so
tests can pass a small fake. Only things with two or more real
implementations, or one real and one fake, get one. Everything else is a
plain class.

Shared models (in `contracts/`):

```python
# app/contracts/tools.py
from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field

ToolName = Literal[
    "places.search",
    "places.nearby",
    "places.details",
    "categories.list",
    "areas.resolve",
]

ToolErrorType = Literal[
    "invalid_arguments",
    "denied",
    "unauthorized",
    "not_found",
    "rate_limited",
    "timeout",
    "unavailable",
    "invalid_output",
]


class ToolCall(BaseModel):
    """A normalised request to run one tool. Provider-independent."""

    model_config = ConfigDict(frozen=True)

    call_id: str
    name: ToolName
    arguments: dict[str, Any]


class ToolError(BaseModel):
    model_config = ConfigDict(frozen=True)

    type: ToolErrorType
    message: str
    retryable: bool


class ToolResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    call_id: str
    name: ToolName
    ok: bool
    data: dict[str, Any] | None = None
    error: ToolError | None = None
    latency_ms: int = Field(ge=0)
    attempts: int = Field(ge=1)
    execution_id: str  # ai.tool_executions.id
```

`dict[str, Any]` appears only at the tool boundary, where the payload is
checked immediately against the tool's own Pydantic model. Everything after
that point is typed. (`Any` is allowed in Python here because it is the
documented JSON boundary. The "no `any`" rule in the brief applies to TS.)

The interfaces:

```python
# app/tools/executor.py (Protocol part)
from typing import Protocol

class ToolExecutor(Protocol):
    async def execute(self, ctx: RunContext, call: ToolCall) -> ToolResult: ...
    async def execute_many(
        self, ctx: RunContext, calls: list[ToolCall]
    ) -> list[ToolResult]: ...
```

```python
# app/agents/planner.py
class Planner(Protocol):
    async def plan(
        self, ctx: RunContext, intent: IntentFrame, state: AgentState
    ) -> Plan: ...
```

```python
# app/policies/engine.py
class PolicyDecision(BaseModel):
    allowed: bool
    reason: Literal[
        "ok", "tool_not_allowed", "budget_tool_calls", "budget_tokens",
        "budget_cost", "deadline", "cancelled", "medicine_rule", "bad_arguments",
    ]

class PolicyEngine(Protocol):
    def check_tool_call(
        self, ctx: RunContext, state: AgentState, call: ToolCall
    ) -> PolicyDecision: ...
    def check_continue(self, ctx: RunContext, state: AgentState) -> PolicyDecision: ...
    def check_response(
        self, ctx: RunContext, state: AgentState, parts: list[MessagePart]
    ) -> list[MessagePart]: ...  # returns the parts after the medicine rule
```

```python
# app/context/manager.py
class ContextManager(Protocol):
    async def build(
        self, ctx: RunContext, conversation_id: str, user_message: str
    ) -> ModelContext: ...
    async def save_location(
        self, ctx: RunContext, location: LocationContext
    ) -> None: ...
```

```python
# app/persistence/repositories.py
class ConversationRepository(Protocol):
    async def create(self, user_id: str, title: str | None) -> ConversationRow: ...
    async def get(self, user_id: str, conversation_id: str) -> ConversationRow | None: ...
    async def list(
        self, user_id: str, cursor: str | None, limit: int, status: str | None
    ) -> tuple[list[ConversationRow], str | None]: ...
    async def update(
        self, user_id: str, conversation_id: str, title: str | None, status: str | None
    ) -> ConversationRow | None: ...
    async def delete(self, user_id: str, conversation_id: str) -> bool: ...
    async def delete_all(self, user_id: str) -> int: ...
    async def append_message(
        self, user_id: str, conversation_id: str, message: NewMessage
    ) -> MessageRow: ...
    async def append_parts(
        self, user_id: str, message_id: str, parts: list[NewPart]
    ) -> None: ...
    async def page_messages(
        self, user_id: str, conversation_id: str, before_message_id: str | None, limit: int
    ) -> list[MessageWithParts]: ...
```

Every method takes `user_id` first and filters by it. There is no method
that reads a row by id alone. That is how "another user's row is a 404" is
built in, not left to each caller.

```python
# app/orchestrator/run_manager.py (Protocol part)
class RunManager(Protocol):
    async def start(
        self, principal: Principal, conversation_id: str, request: StartRunRequest,
        idempotency_key: str,
    ) -> StartedRun: ...        # persists, schedules the task, returns at once
    async def get(self, principal: Principal, run_id: str) -> RunStatus: ...
    async def cancel(self, principal: Principal, run_id: str) -> RunStatus: ...
    async def shutdown(self, deadline_s: float) -> None: ...
```

```python
# app/persistence/redis_store.py (Protocol part)
class EventSink(Protocol):
    async def emit(self, run_id: str, event_type: AiEventType, payload: BaseModel) -> int: ...
        # returns the seq it assigned (gapless, starts at 1)
    async def close(self, run_id: str, ttl_s: int) -> None: ...  # sets the TTL

class EventSource(Protocol):
    def tail(self, run_id: str, after_seq: int) -> AsyncIterator[AiEventEnvelope]: ...
```

```python
# app/providers/base.py
class ProviderAdapter(Protocol):
    name: str

    async def chat(self, req: ChatRequest) -> ChatResponse: ...
    async def structured(self, req: StructuredRequest[T]) -> StructuredResponse[T]: ...
    def stream(self, req: ChatRequest) -> AsyncIterator[StreamDelta]: ...
    async def health(self) -> ProviderHealth: ...

class ModelRouter(Protocol):
    def choose(self, task: ModelTask, state: RouterState) -> ModelChoice: ...
    async def run_chat(self, task: ModelTask, req: ChatRequest) -> ChatResponse: ...
```

The provider types are specified in [agent-runtime.md section 9](./agent-runtime.md#9-provider-abstraction-l-proposed).

`RunContext` is the per-run bundle every function receives. It is a frozen
dataclass, never a global:

```python
# app/core/limits.py and app/orchestrator/run_executor.py
from dataclasses import dataclass

@dataclass(frozen=True)
class RunContext:
    run_id: str
    conversation_id: str
    user_id: str
    locale: Literal["ar", "en"]
    request_id: str
    tool_token: str            # forwarded, never logged
    budget: RunBudget          # mutable counters inside, see agent-runtime.md
    deadline: Deadline
    cancel: CancelSignal       # checks asyncio cancel and the Redis cancel key
    sink: EventSink
```

## 4. Dependency injection [PROPOSED]

No DI framework. FastAPI `Depends` supplies per-request values. One
app-scoped `Container` holds the long-lived objects and is built once in
the lifespan.

```python
# app/container.py
from dataclasses import dataclass
import httpx
import redis.asyncio as aioredis
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker, AsyncSession

@dataclass(frozen=True)
class Container:
    settings: Settings
    engine: AsyncEngine
    sessions: async_sessionmaker[AsyncSession]
    redis: aioredis.Redis
    tool_http: httpx.AsyncClient          # base_url = AI_API_BASE_URL
    clock: Clock
    conversations: ConversationService
    runs: RunManager
    events: EventSource
    router: ModelRouter
    tools: ToolRegistry


async def build_container(settings: Settings) -> Container: ...
```

```python
# app/main.py
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
from fastapi import FastAPI

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = Settings()                       # fails fast on a bad env
    configure_logging(settings)
    container = await build_container(settings)
    app.state.container = container
    await container.runs.sweep_stale()          # startup sweep, see section 8
    app.state.accepting = True
    try:
        yield
    finally:
        app.state.accepting = False             # readyz now fails
        await container.runs.shutdown(settings.shutdown_grace_s)
        await container.tool_http.aclose()
        await container.redis.aclose()
        await container.engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    register_error_handlers(app)
    app.include_router(health_router)
    app.include_router(v1_router, prefix="/v1")
    return app
```

The interactive docs are off in the container. The OpenAPI JSON for the
contract test is produced by a CLI command (`python -m app.contracts.export`),
not served.

```python
# app/api/deps.py
from typing import Annotated
from fastapi import Depends, Header, Request

def get_container(request: Request) -> Container:
    return request.app.state.container  # type: ignore[no-any-return]  # one place

async def get_principal(
    container: Annotated[Container, Depends(get_container)],
    authorization: Annotated[str | None, Header()] = None,
) -> Principal:
    """Verify the NestJS assertion. See section 6."""
    ...

async def get_session(
    container: Annotated[Container, Depends(get_container)],
) -> AsyncIterator[AsyncSession]:
    async with container.sessions() as session:
        yield session

PrincipalDep = Annotated[Principal, Depends(get_principal)]
```

Tests build a `Container` with fakes (fake provider, `fakeredis`, a test
Postgres, `respx` for NestJS) and call `create_app()` with an override.
Nothing is imported as a singleton, so nothing needs patching.

## 5. Settings [PROPOSED]

```python
# app/settings.py
from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="", extra="ignore", case_sensitive=True)

    # Service trust (README: Service-to-service trust)
    AI_SERVICE_SECRET: SecretStr
    AI_TOOLS_SECRET: SecretStr | None = None   # only to read exp, may be unset

    # Data
    AI_DATABASE_URL: SecretStr
    AI_REDIS_URL: str = "redis://redis:6379/0"
    AI_API_BASE_URL: str = "http://api:4700"

    # Providers
    AI_PROVIDER_PRIMARY: str
    AI_PROVIDER_FALLBACK: str | None = None
    # AI_PROVIDER_<NAME>_API_KEY are read by each adapter factory from the env.

    # Limits (README: Limits)
    AI_MAX_PLANNING_ITERATIONS: int = Field(5, ge=1, le=10)
    AI_MAX_TOOL_CALLS: int = Field(12, ge=1, le=40)
    AI_MAX_PARALLEL_TOOLS: int = Field(4, ge=1, le=8)
    AI_RUN_DEADLINE_S: int = Field(40, ge=5, le=120)
    AI_TOOL_MAX_RETRIES: int = Field(2, ge=0, le=4)
    AI_MAX_ACTIVE_RUNS_PER_USER: int = Field(2, ge=1)
    AI_MAX_ACTIVE_RUNS: int = Field(20, ge=1)
    AI_MAX_INPUT_TOKENS: int = 60000
    AI_MAX_OUTPUT_TOKENS: int = 4000
    AI_MAX_RUN_COST_MICROS: int = 50000
    AI_MAX_USER_DAILY_COST_MICROS: int = 500000
    AI_MAX_USER_DAILY_MESSAGES: int = 100
    AI_EVENT_TTL_S: int = 900

    # Observability
    AI_SENTRY_DSN: str | None = None
    SENTRY_ENVIRONMENT: str = "development"
    SENTRY_RELEASE: str | None = None
    OTEL_EXPORTER_OTLP_ENDPOINT: str | None = None

    @property
    def shutdown_grace_s(self) -> float:
        # run deadline plus a margin. Compose stop_grace_period must be larger.
        return float(self.AI_RUN_DEADLINE_S) + 5.0
```

The `ai-migrate` job reads `AI_MIGRATION_DATABASE_URL` through `migrations/env.py`
directly, not through `Settings`, so the running service never holds the
migrator role's credentials.

`Settings()` is built once in the lifespan. A missing secret stops the
process at startup, so a wrong deploy shows up at once, not at the first run.

## 6. HTTP API [PROPOSED]

Routes are the ones in the [README](./README.md#fastapi-internal-api-called-only-by-nestjs).
Every `/v1/*` route requires the assertion. Response bodies below are the
FastAPI side. NestJS wraps them as `{ data }` for the mobile app and maps
errors (see [nestjs-api-specification.md](./nestjs-api-specification.md)).
FastAPI error bodies use `{ "code": "...", "message": "..." }`.

### 6.1 Assertion verification dependency

```python
# app/core/auth.py
import jwt
from pydantic import BaseModel, ConfigDict

class Principal(BaseModel):
    model_config = ConfigDict(frozen=True)

    user_id: str         # sub
    session_id: str      # sid
    locale: Literal["ar", "en"]
    request_id: str      # rid
    jti: str


class AssertionInvalid(Exception):
    """Raised with a stable reason. Mapped to 401 by the error handler."""
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def verify_assertion(token: str, secret: str, *, now: float) -> Principal:
    claims = jwt.decode(
        token,
        secret,
        algorithms=["HS256"],
        audience="hawaleak-ai",
        issuer="hawaleak-api",
        options={"require": ["exp", "iat", "sub", "sid", "rid", "jti", "aud", "iss"]},
        leeway=5,
    )
    if claims["locale"] not in ("ar", "en"):
        raise AssertionInvalid("bad_locale")
    return Principal(
        user_id=claims["sub"], session_id=claims["sid"], locale=claims["locale"],
        request_id=claims["rid"], jti=claims["jti"],
    )
```

Rules:

1. Only `HS256`. The `algorithms` list is fixed, so `alg: none` and key
   confusion fail.
2. `iss`, `aud`, `exp`, `iat` are required. The 60 s lifetime comes from
   NestJS. FastAPI also rejects `exp - iat > 120`.
3. **Replay:** the `jti` is stored in Redis with `SET key NX EX 120` on
   first use. A second use of the same `jti` is rejected with 401
   (`assertion_replayed` in the log). Every NestJS call mints a new assertion,
   including a stream resume, so a legitimate client never reuses one.
   If Redis is down, replay protection is skipped, and `/readyz` already
   fails, so no new run starts anyway. [OPEN: measure whether replay
   protection is worth a Redis call per request, given the 60 s lifetime and
   the private network. Default: on.]
4. Failure is always `401 { "code": "AI_UNAUTHENTICATED" }` with the reason
   only in the log. **[New name]** This code is internal. NestJS never forwards
   it to the app. It turns it into a 502 and an alert, because it means
   NestJS and FastAPI disagree about the secret.
5. The dependency never reads a user id from the body, path or query. The
   only exception is `DELETE /v1/users/{userId}/data`, which also requires
   `userId == principal.user_id`, else 404.

### 6.2 Endpoint contracts

```python
# app/contracts/conversations.py
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

class ConversationOut(BaseModel):
    id: str
    title: str | None
    status: Literal["active", "archived"]
    created_at: datetime
    updated_at: datetime
    last_message_at: datetime | None

class CreateConversationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str | None = Field(default=None, max_length=120)

class PatchConversationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str | None = Field(default=None, min_length=1, max_length=120)
    status: Literal["active", "archived"] | None = None

class ConversationPage(BaseModel):
    items: list[ConversationOut]
    next_cursor: str | None
```

The column names and the exact `status` values are decided in
[database-design.md](./database-design.md). If that file differs, it wins
for the database and this model follows it.

```python
# app/contracts/runs.py
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

RunState = Literal[
    "queued", "running", "awaiting_approval",
    "completed", "failed", "cancelled", "interrupted",
]

# LocationContext (GpsLocation | AreaLocation | NoLocation) is defined once in
# app/contracts/location.py; see location-and-search.md § 2. Not redefined here.
from app.contracts.location import LocationContext
from app.contracts.base import ContractModel  # camelCase on the wire, see below

class ClientContext(ContractModel):
    locale: Literal["ar", "en"]
    app_version: str = Field(max_length=40)

class StartRunIn(ContractModel):
    run_id: UUID                      # uuidv7 minted by NestJS (it is in the tool token)
    text: str = Field(min_length=1, max_length=1000)
    location: LocationContext
    client_context: ClientContext
    tool_token: str                   # minted by NestJS, forwarded to tool calls
    tool_token_exp: int               # epoch seconds, so FastAPI need not hold the secret
    client_message_id: str | None = None

class RunStatusOut(ContractModel):
    run_id: str
    conversation_id: str
    state: RunState
    started_at: datetime | None
    ended_at: datetime | None
    failure_reason: str | None
    input_tokens: int
    output_tokens: int
    cost_micros: int
    tool_calls: int
```

`tool_token_exp` is sent next to the token so FastAPI does not need
`AI_TOOLS_SECRET` to know when the token expires. It is advisory: NestJS is
what actually enforces `exp`. This matches the README note that
`AI_TOOLS_SECRET` "can be unset in `ai`".
**[New name]** `tool_token` and `tool_token_exp` are fields of the run request body.

**Wire casing.** Every contract model inherits `ContractModel`
(`app/contracts/base.py`): `ConfigDict(alias_generator=to_camel,
populate_by_name=True, extra="forbid")`, serialised with `by_alias=True`.
Python attributes are snake_case; **every JSON body and every SSE payload on
every wire is camelCase** (`runId`, `toolToken`, `accuracyM`). NestJS
therefore forwards bodies and streams without renaming fields.

| Route | Request | Success | Errors (see [README](./README.md#error-codes-upper_snake-in-the-code-field)) |
| :--- | :--- | :--- | :--- |
| `POST /v1/conversations` | `CreateConversationIn` | 201 `ConversationOut` | none beyond auth |
| `GET /v1/conversations?cursor&limit&status` | query | 200 `ConversationPage` | none |
| `GET /v1/conversations/{id}?beforeMessageId&limit` | query | 200 `ConversationDetail` (conversation and a page of messages with `visibility='user'` parts only) | `AI_CONVERSATION_NOT_FOUND` |
| `PATCH /v1/conversations/{id}` | `PatchConversationIn` | 200 `ConversationOut` | `AI_CONVERSATION_NOT_FOUND` |
| `DELETE /v1/conversations/{id}` | none | 204 | `AI_CONVERSATION_NOT_FOUND`. A delete while a run is active cancels the run first, then deletes |
| `POST /v1/conversations/{id}/runs` | header `Idempotency-Key`, body `StartRunIn` | 200 `text/event-stream` | `AI_CONVERSATION_NOT_FOUND`, `AI_RUN_ACTIVE`, `AI_TOO_MANY_ACTIVE_RUNS`, `AI_RATE_LIMITED`, `AI_BUDGET_EXCEEDED`, `AI_IDEMPOTENCY_CONFLICT` |
| `GET /v1/runs/{id}` | none | 200 `RunStatusOut` | `AI_RUN_NOT_FOUND` |
| `POST /v1/runs/{id}/cancel` | none | 202 `RunStatusOut` | `AI_RUN_NOT_FOUND`, `AI_RUN_NOT_CANCELLABLE` |
| `GET /v1/runs/{id}/events?after=` | `Last-Event-ID` or `after` | 200 `text/event-stream` | `AI_RUN_NOT_FOUND`, `AI_CURSOR_EXPIRED` |
| `DELETE /v1/users/{userId}/data` | none | 204. Idempotent: deleting nothing is still 204 | 404 if `userId` differs from the assertion's `sub` |
| `GET /healthz` | none | 200 `{ "status": "ok" }` | never fails unless the process is dead |
| `GET /readyz` | none | 200 `{ "db": true, "redis": true, "accepting": true }` | 503 with the same body when any is false |

Pre-stream errors on `POST .../runs` are plain JSON, sent before the 200
and the SSE headers. Once the 200 is sent, failures are `run.failed` events.
`AI_RATE_LIMITED` here is the FastAPI-side per-user daily message count
(`AI_MAX_USER_DAILY_MESSAGES`). The per-minute throttle is NestJS's.

Active-run checks happen in this order, all before the run row is created:

1. Idempotency lookup (same key and same body hash returns the existing run,
   see [section 7](#7-run-lifecycle-from-request-to-final-output-proposed)). Same key,
   different body: `AI_IDEMPOTENCY_CONFLICT`.
2. Conversation exists for this user.
3. Daily message count and daily cost (`AI_BUDGET_EXCEEDED`).
4. The conversation has no run in `queued` or `running`: `AI_RUN_ACTIVE`.
5. Per-user active counter below `AI_MAX_ACTIVE_RUNS_PER_USER`:
   `AI_TOO_MANY_ACTIVE_RUNS`.
6. Instance active count below `AI_MAX_ACTIVE_RUNS`, else the run is
   `queued` and waits for a slot, up to 5 s, then `AI_TOO_MANY_ACTIVE_RUNS`.
   (A queue of waiting runs would make a distributed system. A short wait is
   enough for a burst.)

### 6.3 SSE endpoint behaviour

`api/v1/sse.py` turns `EventSource.tail()` into `text/event-stream`:

```python
# app/api/v1/sse.py
from collections.abc import AsyncIterator
from fastapi.responses import StreamingResponse

def sse_response(events: AsyncIterator[AiEventEnvelope]) -> StreamingResponse:
    async def body() -> AsyncIterator[bytes]:
        async for ev in events:
            data = ev.model_dump_json(by_alias=True)
            yield f"id: {ev.id}\nevent: {ev.type}\ndata: {data}\n\n".encode()

    return StreamingResponse(
        body(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
```

- `tail()` reads the Redis stream `ai:run:<runId>:events` with a blocking
  `XREAD`, starting after the given `seq`. It yields a `heartbeat` event if
  nothing arrived for 15 s. It ends after a terminal event (`run.completed`
  or `run.failed`).
- If the client disconnects, Starlette cancels the generator. That ends the
  tail only. The run task is not touched.
- Heartbeats are written by the **tail**, not by the run, and are not stored
  in the stream, so they do not use `seq` numbers. **[OPEN]** The
  [streaming-protocol.md](./streaming-protocol.md) writer decides whether
  heartbeats carry a `seq`. The README says seq is gapless, so this file
  assumes heartbeats are transport only and have `seq: 0`, with no `id:` line,
  so they never move the client's cursor.

## 7. Run lifecycle: from request to final output [PROPOSED]

Numbered steps, from the moment FastAPI receives `POST /v1/conversations/{id}/runs`.

1. **Verify.** `get_principal` verifies the assertion (section 6.1).
   FastAPI sets the logging context (`request_id`, `user_id_hash`).
2. **Admission.** The checks in section 6.2 in order. Any failure is a JSON
   error and **no row is created**, except idempotency, which returns the
   existing run.
3. **Persist.** In one DB transaction: insert the user `messages` row with
   its `text` part, insert `agent_runs` with state `queued`, and store the
   idempotency key and body hash on the run row. A unique index on
   `(user_id, idempotency_key)` makes a concurrent duplicate fail and fall
   back to step 2's lookup.
4. **Reserve.** Increment the Redis per-user active counter
   (`ai:active:<userId>`, TTL = deadline + 60 s, so a crash can't leak a
   slot forever). Increment the in-process instance counter.
5. **Schedule.** `RunManager` creates `asyncio.create_task(executor.run(...))`
   and stores it in its registry (`dict[run_id, RunHandle]`). The task is
   **owned by the manager**, not by the request. The task holds the only
   strong reference the manager needs, and it is removed from the registry
   in a `finally` block.
6. **Return.** The route returns the SSE response, which tails the Redis
   stream from `seq` 0. The HTTP handler is now independent of the run.
7. **Start.** The task moves the run to `running` (DB update with
   `started_at`), then emits `run.started`.
8. **Context.** `ContextManager.build()` loads recent messages, the rolling
   summary and the location context, trimmed to the token budget.
9. **Loop.** `AgentRuntime.run()` executes the loop in
   [agent-runtime.md](./agent-runtime.md): intent, plan, tools, evaluate,
   expand or stop. Each phase emits an `agent.thinking` status key. Each tool
   emits `tool.started` and `tool.completed`. After every step the
   runtime checks cancellation, deadline and budgets.
10. **Respond.** The `ResponseBuilder` makes typed parts from the ranked
    tool results. The `PolicyEngine.check_response` applies the medicine rule
    to the parts. The final text is streamed as `message.delta` events.
11. **Persist the result.** In one transaction: insert the assistant
    `messages` row and its parts (`visibility='user'` for user parts,
    `'internal'` for the `tool_call` and `tool_result` parts), update
    `agent_runs` with state `completed`, `ended_at`, usage totals. Set the
    conversation's `last_message_at`. If this is the first run and the
    conversation has no title, set it to the first words of the user message
    ([README open question 10](./README.md#open-questions)).
12. **Close.** Emit `run.completed` (with the message id and parts summary).
    `EventSink.close()` sets the stream TTL to `AI_EVENT_TTL_S`. Release the
    Redis and instance counters. Remove the registry entry.

If the transaction in step 11 fails, the run is `failed` with reason
`persistence` and a `run.failed` event is emitted. The user's own message is
already saved (step 3), so the conversation is intact.

```mermaid
stateDiagram-v2
  [*] --> queued: admitted and persisted
  queued --> running: slot acquired
  queued --> cancelled: cancel before start
  queued --> interrupted: service stopped
  running --> awaiting_approval: approval needed
  awaiting_approval --> running: approved
  awaiting_approval --> cancelled: cancelled or declined
  running --> completed: final parts persisted
  running --> failed: error or limit with nothing to show
  running --> cancelled: user cancel or account deleted
  running --> interrupted: service stopped
  awaiting_approval --> interrupted: service stopped
  completed --> [*]
  failed --> [*]
  cancelled --> [*]
  interrupted --> [*]
```

`awaiting_approval` is not reachable in v1 (see [README run states](./README.md#run-states)).
The transitions to and from it are in the machine so the future is not a
rewrite. The `RunState` machine in `orchestrator/state.py` is a dict of
allowed transitions. Any other transition raises, and a unit test lists them.
Terminal states never change. A transition is a single
`UPDATE ... WHERE id = :id AND state = :expected`, so two writers (a cancel and
a completion) cannot both win.

### 7.1 Idempotency [PROPOSED]

- Key: the `Idempotency-Key` header (uuid), scoped to `(user_id, key)`.
- Stored on `ai.agent_runs`. The body hash is SHA-256 of the canonical
  JSON of `text`, `location` and `conversation_id`. The tool token is not
  in the hash.
- Same key, same hash, any run state: return that run's stream
  (the SSE endpoint attaches to the existing buffer, or sends the persisted
  final message events if the buffer expired). **No second run is created.**
- Same key, different hash: 409 `AI_IDEMPOTENCY_CONFLICT`.
- Keys are kept for the life of the run row, which is the life of the
  conversation. Deleting a conversation deletes its keys.

## 8. Startup sweep and graceful shutdown [PROPOSED]

### 8.1 Startup sweep

In the lifespan, before the app starts accepting (`accepting = True`):

1. `UPDATE ai.agent_runs SET state = 'interrupted', ended_at = now(),
   failure_reason = 'service_restart' WHERE state IN ('queued','running','awaiting_approval')`.
   In v1 there is one instance, so every non-terminal row at startup was
   lost when the previous process stopped. If a second instance is added
   later, the sweep must also check a heartbeat column. **[FUTURE]**
2. For each swept run, `XADD` a `run.failed` event with
   `reason: "interrupted"` to its stream, if the stream still exists, and set
   its TTL. A client that re-attaches then sees a terminal event.
   (The `reason` string is for [streaming-protocol.md](./streaming-protocol.md) to
   confirm. The state is `interrupted`.)
3. Delete the Redis `ai:active:*` counters for those users. They are
   rebuilt from zero.
4. Log one line with the count.

The sweep is idempotent. Running it twice changes nothing.

### 8.2 Graceful shutdown

On `SIGTERM` (Compose `stop`):

1. `app.state.accepting = False`. `/readyz` returns 503, so NestJS and the
   health check stop sending new runs. New `POST .../runs` return 503 `AI_UNAVAILABLE`-equivalent
   (FastAPI code `service_stopping`, which NestJS maps to `AI_UNAVAILABLE`).
2. uvicorn stops accepting connections and waits for open ones up to
   `--timeout-graceful-shutdown 45`. Open connections are SSE tails and
   short requests.
3. `RunManager.shutdown(deadline_s)` waits for in-flight run tasks until
   `AI_RUN_DEADLINE_S + 5` seconds after the signal. Runs finish normally if
   they can.
4. Any run still going at that point is cancelled with `task.cancel()`. The
   executor's `except asyncio.CancelledError` handler marks it
   **`interrupted`** with `failure_reason = 'service_shutdown'`, emits
   `run.failed` (reason `interrupted`), and re-raises. The DB write uses
   `asyncio.shield` and a 2 s timeout so it does finish.
5. Close httpx, Redis and the engine. Exit 0.

A run lost this way is an `interrupted` run. It is not `cancelled` (that
means the user asked) and not `failed` (that means an error or a limit).
The client sends the message again.

Compose `stop_grace_period` must exceed step 3 plus step 4. See
[infrastructure-and-deployment.md](./infrastructure-and-deployment.md): 50 s.

## 9. Single worker process, and why [PROPOSED]

The service runs `uvicorn app.main:create_app --factory --workers 1` (the
default, written out in the command so nobody raises it by habit).

Reasons:

1. **The run registry is in process.** `RunManager` holds the asyncio tasks.
   Cancelling a run means finding its task. With two worker processes, a
   cancel request could land on the process that does not own the run.
2. **Instance limits are in process.** `AI_MAX_ACTIVE_RUNS` and the parallel
   tool semaphore are per process. With N workers they would be N times
   larger and no longer mean what the table says.
3. **Load is I/O, not CPU.** A run is mostly waiting on the model and on tool
   HTTP. One asyncio loop handles 20 active runs (the default limit) with
   room to spare. This is the design assumption. **[OPEN: measure in Phase 1
   and Phase 7]**, see [testing-and-evaluation.md](./testing-and-evaluation.md).
4. **The VPS is small** (README open question 6). More processes cost
   memory that `api` needs.

Cancellation already goes through Redis (the cancel key `ai:cancel:<runId>`,
checked between steps), so the design does not block scale-out. When more
capacity is needed, the changes are:

| Change | Why |
| :--- | :--- |
| Run more than one `ai` container, or `--workers N` | Capacity |
| `POST /v1/runs/{id}/cancel` sets the Redis cancel key and the owning process notices on its next step check | A cancel can arrive at any process. Already how cancel works |
| Instance counter becomes a Redis counter | One global active limit |
| Startup sweep checks a per-run heartbeat | A restart of one process must not mark another's runs as interrupted |
| The SSE tail already reads Redis, so any process can serve it | Already how resume works |

These are [FUTURE]. They are listed so v1 doesn't paint itself into a corner.

## 10. Errors and the error handler [PROPOSED]

```python
# app/api/errors.py
class AiError(Exception):
    def __init__(self, code: str, http_status: int, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.http_status = http_status
        self.message = message
```

- Handlers map `AiError` to `{ "code", "message" }` with its status.
  `RequestValidationError` becomes 422 `{ "code": "AI_INVALID_REQUEST" }`
  **[New name]**, which NestJS treats as a bug in itself (it already
  validated) and maps to 502, not to the user.
- Unknown exceptions become 500 `{ "code": "AI_INTERNAL" }` **[New name]**
  and go to Sentry. The body never carries a stack trace or a message from
  inside.
- Codes in the [README error table](./README.md#error-codes-upper_snake-in-the-code-field)
  are used as they are.

## 11. Observability hooks [PROPOSED]

Details are in [infrastructure-and-deployment.md](./infrastructure-and-deployment.md).
In the service:

- A middleware binds `request_id` (from `X-Request-Id`) and `traceparent` to
  `contextvars`. The run executor binds `run_id`, `conversation_id` and
  `user_id_hash`. The JSON log formatter reads them from the context.
- Every `ToolResult` and every `Usage` goes to metrics at the point it is
  created, in `tools/executor.py` and `providers/router.py`, not in the agent.
- The agent code never logs message text, prompts, model output, tool
  arguments that contain coordinates, or phone numbers.

## 12. Build, lint, test commands [PROPOSED]

```bash
cd services/ai
uv sync --frozen
uv run ruff check . && uv run ruff format --check .
uv run mypy --strict app
uv run pytest -q
uv run python -m app.contracts.export > ../../.tmp/ai-schema.json   # for the contract test
uv run alembic upgrade head          # uses AI_MIGRATION_DATABASE_URL
```

Root `pnpm` scripts do not run these (pnpm ignores `services/`). A separate
CI job `ai-service` runs them. That job is a [CHANGE] to
`.github/workflows/ci.yml`, made in Phase 1. It needs a Postgres service
with PostGIS only if the tests need the core schema. They don't: the `ai`
schema stands alone, so a plain Postgres 18 service is enough.

## 13. Names this document defines

| Item | Note |
| :--- | :--- |
| `tool_token`, `tool_token_exp` in the run request | Needed so FastAPI can forward the token. README says NestJS passes it "in the run request". Field names are new |
| `AI_UNAUTHENTICATED`, `AI_INVALID_REQUEST`, `AI_INTERNAL` | FastAPI-to-NestJS internal codes, never shown to the app |
| `service_stopping` | FastAPI pre-stream code during shutdown |
| `failure_reason` values | Stored on `agent_runs`; the same values as `RunFailReason` in streaming-protocol.md |
| Heartbeat `seq` | See section 6.3 |
