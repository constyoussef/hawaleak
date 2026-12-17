# Hawaleak AI — implementation roadmap

Part of the [Hawaleak AI specification](./README.md). Names, routes, limits and env vars come from the README core.

Status: **Specification, 2026-12-16.** Nothing here is built. **No phase starts until the founder approves this specification and gives it a step in the [ADR-060](../../decisions/ADR-060.md) order** (README open question 3). Phases have no dates. All targets are proposed, not measured.

## Rules for every phase

- Each phase is its own PR or PRs to `dev`. `main` is never pushed to directly.
- Docs are updated in the same PR as the code (this folder, `docs/ai/context.md`, ADR index when needed).
- Every user-facing string goes in both locales (`@hawaleak/i18n`, ADR-061).
- Every new route goes in `apps/api/src/modules/auth/route-access.spec.ts`.
- Empirical verification: run the server and `curl` it. Passing tests alone do not close a phase.
- pnpm only, one lockfile, Jest v29. Python code uses `uv` and stays outside the pnpm workspace.
- No fake data: places, products, availability, prices and distances come from tools only.

## Dependency graph

```mermaid
flowchart LR
  P0["Phase 0: decisions"] --> P1["Phase 1: foundation"]
  P1 --> P2["Phase 2: runtime and providers"]
  P1 --> P3["Phase 3: discovery tools"]
  P2 --> P4["Phase 4: conversations and streaming"]
  P3 --> P4
  P4 --> P5["Phase 5: mobile workspace"]
  P5 --> P6["Phase 6: client actions"]
  P5 --> P7["Phase 7: evaluation and go-live"]
  P6 --> P7
  P0 -. "consumer sign-in" .-> P5
  P0 -. "provider and budget" .-> P2
```

Phases 2 and 3 can go in either order after Phase 1. Phase 4 comes before Phase 5: the APIs and the stream must exist and be verified with `curl` before any mobile work.

## Phase 0: Prerequisites and decisions

**Scope.** Close the questions that block later phases. No code.

**Dependencies.** Founder approval of the spec.

**Deliverables.**
- Answers to README open questions 1 (consumer sign-in), 2 (providers and budget), 3 (ADR-060 slot), 6 and 7 (capacity checks planned in Phase 1).
- A consumer sign-in path: build [ADR-039](../../decisions/ADR-039.md) phone sign-in, or reuse owner-mode phone and password (`POST /auth/owner/login`, `/auth/owner/signup`). If new, a new ADR.
- A provider shortlist (Arabic Egyptian dialect, tool calling, structured output, latency from the VPS, no training on user data) and a monthly budget, which sets `AI_MAX_RUN_COST_MICROS` and `AI_MAX_USER_DAILY_COST_MICROS`.
- A step for AI in the ADR-060 table, recorded in an ADR amendment or a new ADR.

**Acceptance criteria.** Each question has a written answer with a date in this README. The ADR-060 slot exists.

**Tests.** None.

**Risks.** Provider choice delays Phase 2. Sign-in choice delays Phase 5.

**Definition of Done.** README open questions 1, 2, 3 marked decided; ADR index updated.

## Phase 1: Infrastructure and service foundation

**Status (2026-12-16): the Python service and infrastructure half is [EXISTING]**: `services/ai/` (`app/main.py`, `app/config.py`, `app/contracts/`, `app/core/auth.py`, `app/core/logging.py`, `app/api/health.py`), `services/ai/Dockerfile`, `services/ai/migrations/versions/0001_baseline.py`, `services/ai/db/roles.sql` and `verify_roles.sql`, the `ai`, `redis` and `ai-migrate` services in `docker-compose.yaml`, the nginx `/internal/` 404, the `test-ai-service` job in `ci.yml`, the `ai-migrate` step in `cd.yml`, `services/ai/.env*.example`, and RUNBOOK section 13. Still open: Neon connection count (needs the Neon dev branch), VPS memory (local figures only: `ai` 69 MiB, `redis` 10 MiB idle), confirming `roles.sql` on Neon.

**Scope.** An empty but deployable AI service that cannot hurt the core.

**Dependencies.** Phase 0 (slot). Open questions 6 and 7 measured here.

**Deliverables.**
- `services/ai/` skeleton: `pyproject.toml` (uv), `app/main.py`, `app/config.py`, `app/contracts/`, `GET /healthz` and `GET /readyz` (database and Redis).
- `services/ai/Dockerfile` (non-root, port 4710).
- `docker-compose.yaml`: `ai` and `redis` services (proposed), compose network only, health checks, resource limits, no `ports:`.
- API: `AI` flag and `apps/api/src/modules/ai/ai-enabled.guard.ts` (`AiEnabledGuard`, same pattern as `riders/riders-enabled.guard.ts`); `ai` field in `GET /health` (`health.controller.ts`).
- Trust libraries: assertion signer in `apps/api/src/modules/ai/` and verifier in `services/ai/app/`; tool-token minting and `InternalAiGuard` skeleton.
- `ai.use` in `auth/permissions.ts` for `USER` and `PLACE_OWNER`.
- `ai` schema, roles `ai_migrator` and `ai_app`, Alembic baseline in `services/ai/migrations/`.
- JSON logging with `requestId`, `conversationId`, `runId`.
- CI: a Python job (ruff, mypy strict, pytest) in `.github/workflows/ci.yml`; CD: migrate the `ai` schema before `up`.
- nginx: `location /internal/` returns 404 on `api.hawaleak.com`.
- `.env.example` entries for the new variables.

**Acceptance criteria.**
- With `AI` unset, `curl -i /ai/conversations` and `curl -i /internal/ai-tools/places-search` answer 404; `GET /health` shows `ai: false`.
- With `AI=on` and the AI service stopped, `GET /health`, `GET /places/browse` and `POST /auth/login` still answer normally (core unaffected), and `/ai/*` answers `503 AI_UNAVAILABLE`. Verified with curl, recorded in the PR.
- `GET /readyz` is 200 only when the database and Redis are reachable.
- A tampered or expired assertion is rejected (401).
- Neon connection count with the second pool is measured and written down. VPS memory with `ai` and `redis` is measured and written down.
- The `ai` migration runs with `ai_migrator` and cannot touch `public`.

**Tests.** Jest: `AiEnabledGuard`, assertion signing, `route-access.spec.ts`, `ai` in health. pytest: config, assertion verification, health. CI: Python job green; Prisma drift check ignores `ai`.

**Risks.** Memory or connection limits (open questions 6 and 7). A second toolchain slows CI.

**Definition of Done.** PR merged to `dev`; flag off by default; empirical curl checks recorded; docs updated; no change to core behaviour.

## Phase 2: Runtime and providers

**Status (2026-12-16): built [EXISTING]** in `services/ai/` (see [fastapi-service-specification.md § 0.1](./fastapi-service-specification.md)). Provider **OpenAI**, total model budget **$5 per month**, decided by the founder the same day (README open question 2). Unit tests (fake provider, `respx` for the OpenAI adapter, `fakeredis`) need no network; persistence tests run against Postgres 18 and Redis 7 when `AI_TEST_*` is set. Not done, by design: **a real-key check** (nobody has called the OpenAI API; the founder runs `RUNBOOK.md` section 13.6 with their own key).

**Scope.** The agent loop, with a fake provider first and then real providers. No app data yet.

**Dependencies.** Phase 1. Provider and budget from Phase 0.

**Deliverables.**
- `services/ai/app/providers/`: adapter interface (chat, structured output, tool calling, streaming, usage, cost estimate), `fake` adapter, one real adapter, model router.
- `services/ai/app/runtime/`: states, planner, orchestrator, executor, policy engine, limits, cancellation, idempotency.
- `services/ai/app/tools/registry.py`: registry with schema-checked tools (fake tools in tests).
- Usage tracking per run into `ai.agent_runs`.
- Env vars from the README limits table.

**Acceptance criteria.**
- With the fake provider, a scripted run reaches `completed`; limits stop a looping script at exactly the configured iteration, tool, time and token values.
- Cancellation stops a run within 2 s (proposed target).
- Provider failure switches to the fallback; both failing ends in `run.failed`.
- Usage and cost are written for every run.

**Tests.** Unit tests for each limit, retry, timeout and cancellation; property tests for state transitions; adapter contract tests run against `fake`.

**Risks.** Provider API changes; cost surprises during development. Mitigation: the fake provider covers CI; real calls only in manual runs.

**Definition of Done.** PR merged; runtime has no network need in CI; no secrets in the repo; docs updated.

## Phase 3: Discovery integration

**Status (2026-12-16): NestJS half built [EXISTING]** (`apps/api/src/modules/ai/internal/`; as-built notes in [tool-contracts.md §15](./tool-contracts.md#15-as-built-nestjs-phase-3-2026-12-16)): five tool endpoints, `InternalAiGuard` finished (deleted-user check, 40-call run ceiling), HTTP-level Jest specs, `curl` checks against the Neon dev database. Not done: PostGIS integration tests for the tools (the existing `place-geo.integration.spec.ts` covers `findNearby`), the paper-and-pen test on a test database, and the FastAPI half (separate).

**Scope.** The read-only tools over real Hawaleak data, through NestJS.

**Dependencies.** Phase 1 (guard and tokens). Independent of Phase 2 for the NestJS side.

**Deliverables.**
- `apps/api/src/modules/ai/internal/`: controllers for `places-search`, `places-nearby`, `place-details`, `categories-list`, `areas-resolve` (README table), DTOs with class-validator, wrapping `PlacesDiscoveryService`, `AreaService` and the public place read.
- `services/ai/app/tools/`: the matching tool definitions, schemas and clients.
- Runtime logic in FastAPI for search expansion, ranking and confidence ([location-and-search](./location-and-search.md)).
- Availability is always `unknown` until a data source exists.
- Medicine rule in policy.

**Acceptance criteria.**
- Each tool endpoint rejects a missing, expired, wrong-audience or wrong-`tools` token (401 or 403), and a deleted user.
- Tool outputs contain no field outside `PUBLIC_PLACE`; a test fails if one appears.
- Distance is `distanceKm`, straight-line, rounded to 0.1, from NestJS only.
- Paper-and-pen scenario returns only places that exist in the test database.
- A medicine request never produces an availability claim (test).

**Tests.** Jest: guard, DTO and service tests; integration tests on a PostGIS test database. pytest: tool schemas, expansion and ranking with canned tool results.

**Risks.** Search is in-memory capped at 1000 candidates until BL4 ships. Thin results on small areas.

**Definition of Done.** PR merged; `route-access.spec.ts` lists every internal route; curl checks recorded; docs updated.

## Phase 4: Conversations and streaming

**Scope.** Public APIs, persistence, run management and SSE. Done before any mobile work.

**Dependencies.** Phases 2 and 3.

**Deliverables.**
- `apps/api/src/modules/ai/`: public `/ai/*` routes from the README, DTOs, SSE proxy without whole-body buffering, idempotency header, error codes.
- `services/ai/app/`: `/v1/*` API, repositories for all `ai` tables, run manager, startup sweep (`interrupted`), Redis event buffer, resume.
- Account deletion calls `DELETE /v1/users/{userId}/data` ([ADR-062](../../decisions/ADR-062.md)), and cancels active runs.
- `packages/types/src/ai/` mirror and the CI contract test.
- nginx location for the AI stream (buffering off, long read timeout).

**Acceptance criteria.**
- `curl -N` on `POST /ai/conversations/:id/messages` shows `run.started` first and `run.completed` last, with gapless `seq` per run.
- Killing the client mid-run and calling `GET /ai/runs/:runId/events` with `Last-Event-ID` returns the missed events with no duplicates; a cursor older than the buffer gives 410 `AI_CURSOR_EXPIRED`.
- A user cannot read or cancel another user's conversation or run (404).
- Restarting the AI service mid-run leaves the run `interrupted` after the sweep.
- Deleting one and all conversations removes all their rows; account deletion removes them too.
- Time to first event is recorded; a proposed target is under 2 s.

**Tests.** Jest: proxy, ownership, idempotency, audience, route-access. pytest: run lifecycle, resume, sweep, deletion cascade. Contract test TS vs Pydantic. A streaming test through NestJS with a fake provider.

**Risks.** Proxy buffering by nginx or Express. Redis loss. Duplicate events on resume.

**Definition of Done.** PR merged; end-to-end curl transcript in the PR; flag off in production; docs updated.

## Phase 5: Adaptive workspace (mobile)

**Scope.** The consumer app experience. Requires the consumer sign-in path from Phase 0.

**Dependencies.** Phase 4. Open questions 1 and 5 decided.

**Deliverables.**
- `apps/mobile/src/` layered AI files (`app/ai/`, `components/ai/`, `hooks/useAi*.ts`, `store/useAiWorkspaceStore.ts`, `lib/ai/`, `i18n/ai.ts`): API and SSE client, stores (zustand), part renderers (text, place cards, map, comparison, clarification, notice, error), status line, history list, cancel and retry, location prompt and manual area fallback, sign-in prompt for signed-out users.
- Entry points shown only when `/health` says `ai: true` and the user is signed in.
- Strings under `ai.*` in both locales; theme tokens only.
- If the SSE client needs a new dependency, it is approved first.

**Acceptance criteria.**
- The paper-and-pen flow shows status keys, then place cards and a map, on a device or simulator.
- Dropping the network mid-run reconnects and completes without duplicate cards.
- Arabic and English both render correctly, RTL included.
- Signed-out users see the sign-in prompt and no AI call is made.
- Denying location leads to the manual area picker.

**Tests.** jest-expo and Testing Library for stores and renderers with a mocked stream; i18n key parity test; manual device check recorded.

**Risks.** No streaming client today; RN SSE quirks; map fallback without a token.

**Definition of Done.** PR merged; checked on iOS and Android; docs updated; flag still off in production.

## Phase 6: Client actions

**Status (2026-12-17): built** on `feat/ai-phase6-actions`; see [expo-workspace-integration § 21](./expo-workspace-integration.md). Real-device check of the five actions is still open. No server table, no server write, no contract change.

**Scope.** Let the agent propose actions the user taps. All run in the app.

**Dependencies.** Phase 5.

**Deliverables.**
- `action_proposal` rendering for `open_place`, `directions` (`src/lib/directions.ts`), `call`, `whatsapp`, `save_place`.
- Save uses the device-local `useSavedStore`. **There is no server favorites table, and none is added without a separate decision.**
- Filters in the workspace (open now, distance, category).
- Usage events follow ADR-049 (a tap on call, WhatsApp or directions is already an event).
- Approval framework (`ai.action_approvals`, `approval.required`, `awaiting_approval`): **[FUTURE]**, built only if a server-side sensitive action is approved by the founder.

**Acceptance criteria.**
- Each action works from a card on a device. The agent cannot run any action by itself.
- An action proposal naming a place not in the run's tool results is not rendered.
- No server write happens for any v1 action.

**Tests.** Component tests per action; test that proposals are validated against run results.

**Risks.** Users expect favorites to sync across devices; they will not.

**Definition of Done.** PR merged; docs updated; no new server table.

## Phase 7: Evaluation and production readiness

**Status (2026-12-17): built locally [EXISTING], launch items pending.** Built: the 151-case Arabic evaluation set and runner (`services/ai/tests/eval/`, hard gates enforced in CI with the fake provider, `--provider openai` ready for the real run), security tests (pytest and Jest, a 37-item injection corpus), the load driver (`services/ai/tests/load/`, run on a throwaway local stack), cost monitoring (`ai.run.cost`, `ai.budget.near_cap`, `python -m app.ops.cost_report`), RUNBOOK section 14, [go-live-checklist.md](./go-live-checklist.md) and a DRAFT [privacy-draft.md](./privacy-draft.md). **Not done, needs the founder:** the real-model evaluation run, VPS and Neon load numbers, the full-flow staging run (needs Phase 6), legal review, publishing the privacy page and store answers, and the decision to set `AI=on`.

**Scope.** Prove quality, safety, load and cost, then go live.

**Dependencies.** Phases 5 and 6.

**Deliverables.**
- Arabic evaluation sets (Egyptian dialect, with paper-and-pen and medicine cases) in `services/ai/tests/eval/`, with a runner and a report.
- Security tests: ownership, token misuse, prompt injection, arbitrary URL or SQL attempts.
- Load tests: concurrent runs, Neon connections, VPS memory.
- Cost monitoring: per-run and per-day usage, alerts near the caps.
- Privacy page and store privacy answers updated (conversations linked to the account, kept until deleted, how to delete). Legal review under Egypt's law 151/2020.
- Runbook for the AI service in `deploy/vps/RUNBOOK.md`.
- A go-live checklist and the founder's decision to set `AI=on` in production.

**Acceptance criteria.**
- Every evaluation target in [testing-and-evaluation](./testing-and-evaluation.md) is met, or the founder accepts the gap in writing.
- No test returns an invented place, price, distance or availability.
- Medicine requests: zero availability claims in the evaluation set.
- Load test holds the limits (`AI_MAX_ACTIVE_RUNS`) with the core API's `/health` still healthy.
- Privacy page and store answers are live before the flag is turned on.

**Tests.** The evaluation, security and load suites above. A full-flow staging run from the app.

**Risks.** Legal review takes time. Real-provider quality is below target.

**Definition of Done.** All of the above; the flag is switched on in production by the founder only; the README status moves from specification to built.
