# Hawaleak AI — architecture decisions

Part of the [Hawaleak AI specification](./README.md). The README holds the canonical core. The ADR bodies are in [`docs/decisions/`](../../decisions/README.md). This document indexes them, compares the main options and lists the risks.

Status: **Specification, 2026-12-16.** All ADRs below are approved by the founder. Implementation waits for approval of this specification and a step in the [ADR-060](../../decisions/ADR-060.md) order. Everything here is [PROPOSED] unless tagged otherwise.

## 1. Index

### New ADRs (all `Approved (2026-12-16, founder)`)

| ADR | Decision |
| :--- | :--- |
| [ADR-064](../../decisions/ADR-064.md) | Expo apps talk only to NestJS. AI is `/ai/*` on the same API. |
| [ADR-065](../../decisions/ADR-065.md) | AI runs in its own FastAPI service. Supersedes ADR-044 in part (AI only). |
| [ADR-066](../../decisions/ADR-066.md) | FastAPI owns conversation data. NestJS owns identity. No foreign key across. |
| [ADR-067](../../decisions/ADR-067.md) | Same Neon Postgres, isolated `ai` schema, separate roles, Alembic and pool. |
| [ADR-068](../../decisions/ADR-068.md) | Dynamic multi-step agent inside hard limits. |
| [ADR-069](../../decisions/ADR-069.md) | The agent reads app data only through `/internal/ai-tools/*`. |
| [ADR-070](../../decisions/ADR-070.md) | SSE through NestJS, with a Redis event buffer for resume. |
| [ADR-071](../../decisions/ADR-071.md) | Foreground-only location, asked only when needed, manual area, coarse storage. |
| [ADR-072](../../decisions/ADR-072.md) | Docker Compose on the existing VPS. Adds `ai` and `redis`. |
| [ADR-073](../../decisions/ADR-073.md) | Native Python runtime first. No LangGraph, LlamaIndex or vector database. |
| [ADR-074](../../decisions/ADR-074.md) | Signed-in only, kept until the user deletes, consumer app only, medicine rule. Exception to ADR-049. |

### Existing ADRs this spec depends on or amends [EXISTING]

| ADR | Title | Relation |
| :--- | :--- | :--- |
| [ADR-002](../../decisions/ADR-002.md) | Solo founder | Constraint: a second service is a permanent cost |
| [ADR-028](../../decisions/ADR-028.md) | In-process job scheduler | Kept. Redis here is not a job queue |
| [ADR-031](../../decisions/ADR-031.md) | Hosted free tiers + R2 backups | Neon PITR covers the `ai` schema |
| [ADR-039](../../decisions/ADR-039.md) | Optional customer sign-in by phone | Not built. Open question 1 |
| [ADR-040](../../decisions/ADR-040.md) | Catalog with prices now; availability later | Medicine rule; availability states |
| [ADR-044](../../decisions/ADR-044.md) | Modular monolith | Amended in part by ADR-065 [CHANGE] |
| [ADR-049](../../decisions/ADR-049.md) | Usage analytics | Deliberate exception for AI conversations (ADR-074) |
| [ADR-050](../../decisions/ADR-050.md) | PostGIS | Distances come from NestJS, straight-line |
| [ADR-051](../../decisions/ADR-051.md) | SQL search candidates (planned) | Tools wrap search; engine can change behind them |
| [ADR-055](../../decisions/ADR-055.md) | No external map-provider data | No provider data stored from AI |
| [ADR-059](../../decisions/ADR-059.md) | Catalog for restaurants and cafés | `catalog.search` [FUTURE]; no medicine |
| [ADR-060](../../decisions/ADR-060.md) | Order of work | AI needs a step here |
| [ADR-061](../../decisions/ADR-061.md) | Multi-language | Every AI string in both locales |
| [ADR-062](../../decisions/ADR-062.md) | Account management | Account deletion deletes AI data |

## 2. Trade-off analysis

There are no measured baselines yet. These tables compare options by reasoning, not measurement.

### 2.1 Dedicated AI service vs AI inside NestJS

| Criterion | Dedicated FastAPI service | Module in NestJS |
| :--- | :--- | :--- |
| Provider and AI tooling | Strong Python ecosystem | Smaller TypeScript ecosystem |
| Isolation of slow LLM work | Own process and event loop | Shares the core API's event loop |
| Failure domain | Separate; core unaffected | Shared |
| Scaling and restarts | Independent | Together with the API |
| Solo-builder cost (ADR-002) | Higher: language, deploy, tests | Lower |
| Contract drift | Must be tested | None |

**Outcome:** dedicated service ([ADR-065](../../decisions/ADR-065.md)). The cost is accepted on the founder's judgment. Reconsider if the cost outweighs the isolation.

### 2.2 Shared Postgres vs a separate AI database

| Criterion | Shared Neon, `ai` schema | Separate database |
| :--- | :--- | :--- |
| Isolation | Roles and grants | Full |
| Operations and backups | One PITR, one dump job | Two |
| Cost | No new database | Possible new cost |
| Connection budget | Shared, tight on free plan | Separate |
| Restore | Both schemas roll back together | Independent |

**Outcome:** shared with isolated schema ([ADR-067](../../decisions/ADR-067.md)). Revisit if connection limits bite.

### 2.3 NestJS proxy vs direct mobile to FastAPI

| Criterion | Via NestJS | Direct |
| :--- | :--- | :--- |
| Auth and audience checks | One place | Duplicated in FastAPI |
| Public surface | Unchanged | New public host |
| Latency | One extra hop | Lower |
| Streaming | Must proxy | Native |
| Rate limits and flags | Existing patterns | New |

**Outcome:** via NestJS ([ADR-064](../../decisions/ADR-064.md), [ADR-070](../../decisions/ADR-070.md)).

### 2.4 Dynamic agent vs fixed workflow

| Criterion | Dynamic, bounded | Fixed workflow |
| :--- | :--- | :--- |
| Handles odd requests | Yes | Poorly |
| Cost and latency | Vary; capped by limits | Predictable |
| Testability | Harder | Easier |
| Thin results | Can widen and retry | Needs hard-coded branches |

**Outcome:** dynamic with hard limits ([ADR-068](../../decisions/ADR-068.md)).

### 2.5 Native runtime vs LangGraph

| Criterion | Native | LangGraph |
| :--- | :--- | :--- |
| Dependencies | Few | Large, fast-moving |
| Control of limits, streaming, persistence | Full | Through the framework's model |
| Initial effort | Higher | Lower |
| Lock-in | None | Some |

**Outcome:** native first ([ADR-073](../../decisions/ADR-073.md)).

### 2.6 SSE vs WebSockets

| Criterion | SSE | WebSockets |
| :--- | :--- | :--- |
| Direction | Server to client (enough) | Both |
| Auth | Plain HTTP and JWT | Separate handshake |
| Resume | Cursor via `Last-Event-ID` | Custom |
| nginx and proxies | Simple settings | Upgrade handling |
| Mobile client | Needs a streaming fetch or library (open question 5) | Built in |

**Outcome:** SSE ([ADR-070](../../decisions/ADR-070.md)).

### 2.7 Synchronous execution vs background jobs

| Criterion | Run in the request, as a decoupled task | Queue and worker |
| :--- | :--- | :--- |
| Time to first result | Fast, streamed | Extra hop |
| New infrastructure | None beyond Redis for buffer | Queue, worker, retries |
| Survives client disconnect | Yes (asyncio task) | Yes |
| Survives service restart | No: `interrupted`, user resends | Yes |
| Fit with ADR-028 | Yes | No |

**Outcome:** the run is an in-service task started by the request, not a queue ([ADR-072](../../decisions/ADR-072.md), [ADR-070](../../decisions/ADR-070.md)). Runs are at most 40 s, so a lost run is cheap to resend.

### 2.8 Tools vs direct database access

| Criterion | Tools through NestJS | Read-only DB role |
| :--- | :--- | :--- |
| Hidden or draft data | Cannot leak (public paths) | Must be filtered again |
| Search and ranking | One implementation | Reimplemented |
| Latency | Extra call | Lower |
| Audit and limits | Per tool | Hard |
| Credential exposure | None | Core credentials in AI |

**Outcome:** tools ([ADR-069](../../decisions/ADR-069.md)).

## 3. Risks

Likelihood and impact are judgments (L, M, H), not measurements.

| # | Risk | Likelihood | Impact | Mitigation | Owner doc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Distributed monolith: the two services cannot change alone | M | H | AI data private to AI; read-only tools; CI contract test of the shared schemas | [system-architecture](./system-architecture.md) |
| 2 | Excessive internal API calls | M | M | Tool-call and parallelism limits; per-run rate limit in `InternalAiGuard` | [tool-contracts](./tool-contracts.md) |
| 3 | DB contention from the `ai` writes | M | M | Small pooled `ai_app` pool; batch writes; measure in Phase 1 | [database-design](./database-design.md) |
| 4 | Runaway agent | M | H | Iteration, tool, time and token limits; cancellation; per-user active-run cap | [agent-runtime](./agent-runtime.md) |
| 5 | Excessive model cost | M | H | Per-run and per-day cost caps; usage per run; daily message cap; budget set in Phase 0 | [testing-and-evaluation](./testing-and-evaluation.md) |
| 6 | Provider outages | H | M | Primary and fallback adapters; clear `AI_UNAVAILABLE` and `run.failed`; core unaffected | [agent-runtime](./agent-runtime.md) |
| 7 | Stream disconnects | H | M | Heartbeat, event ids, Redis buffer, resume route, persisted final parts | [streaming-protocol](./streaming-protocol.md) |
| 8 | Wrong availability claims | M | H | Every result is `unknown` today; never worded as available; medicine rule hard-coded and tested | [location-and-search](./location-and-search.md) |
| 9 | Prompt injection through place text | M | H | Tool output is data; schema-checked tools; no write tools; no arbitrary URL or SQL | [security-and-permissions](./security-and-permissions.md) |
| 10 | Overengineering | M | M | Native runtime, no queue, no vector DB; phases deliver value alone | [implementation-roadmap](./implementation-roadmap.md) |
| 11 | Solo builder operations load (ADR-002) | H | H | One extra service only; reuse compose and CD; runbook; AI flag off by default | [infrastructure-and-deployment](./infrastructure-and-deployment.md) |
| 12 | VPS memory (open question 6) | M | H | Measure in Phase 1; resource limits; Redis memory cap | [infrastructure-and-deployment](./infrastructure-and-deployment.md) |
| 13 | Neon free plan connection limits (open question 7) | M | H | Pooled host, small pool, measure; move to paid plan if needed | [database-design](./database-design.md) |
| 14 | Consumer sign-in not built (open question 1) | H | H | Phase 0 decision: build ADR-039 or reuse owner-mode accounts; gates Phase 5 | [security-and-permissions](./security-and-permissions.md) |
| 15 | Privacy exception to ADR-049 | M | H | Privacy page and store answers and legal review before release; deletion routes; flag stays off in production until done | [security-and-permissions](./security-and-permissions.md) |
