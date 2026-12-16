# Hawaleak AI: database design

Status: **Specification, 2026-12-16.** Part of the [Hawaleak AI specification](./README.md) (brief §C). Nothing here is built. The names, states, part types and limits come from the README core. This file adds the columns, constraints, roles and operations.

Tags used below follow the [status legend](./README.md#status-legend-used-in-every-document): [EXISTING], [PROPOSED], [CHANGE], [OPEN], [FUTURE].

Related: [fastapi-service-specification.md](./fastapi-service-specification.md) (who reads and writes these tables), [streaming-protocol.md](./streaming-protocol.md) (part payloads), [infrastructure-and-deployment.md](./infrastructure-and-deployment.md) (deploy order), [security-and-permissions.md](./security-and-permissions.md) (privacy), [ADR-066](../../decisions/ADR-066.md) and [ADR-067](../../decisions/ADR-067.md).

## 1. Scope and ownership [PROPOSED]

| Item | Decision |
| :--- | :--- |
| Database | The same Neon Postgres as the core ([ADR-067](../../decisions/ADR-067.md)). One database, two schemas: `public` (Prisma, core) and `ai` (SQLAlchemy and Alembic, AI) |
| Owner of `ai` | FastAPI (`services/ai`). NestJS never reads or writes it |
| Owner of `public` | NestJS and Prisma. FastAPI never reads or writes it |
| Cross-schema links | **None.** No foreign key crosses schemas. `user_id` is plain `text` |
| Keys | `uuid`, uuidv7 generated in Python, no database default (ids sort by time) |
| Time | `timestamptz`, stored in UTC |
| Enum-like columns | `text` plus a named `CHECK`, not Postgres `ENUM` types |
| Deletes | Hard delete. No soft delete, no `deleted_at` |

Why `text` plus `CHECK` and not Postgres enums: adding a value to a Postgres enum is `ALTER TYPE ... ADD VALUE`. It can't run inside a transaction block in older versions, can't be undone, and Alembic autogenerate handles it badly. Changing a `CHECK` is a plain `DROP CONSTRAINT` and `ADD CONSTRAINT` in one transaction, and it reverses. The Pydantic `Literal` types in `services/ai/app/contracts/` are the source of the value lists. A test compares them with the `CHECK` text.

Why no foreign key to `public."User"`: the two schemas have different owners, different roles and different migration tools. A cross-schema key would force `ai_app` to have rights on `public`, and would tie an Alembic migration to a Prisma migration. NestJS is the authority on whether a user exists (see [§9](#9-user-references-and-deletion-proposed)).

## 2. Entity-relationship diagram [PROPOSED]

```mermaid
erDiagram
    conversations ||--o{ messages : "has"
    conversations ||--o{ message_parts : "has"
    conversations ||--o{ agent_runs : "has"
    conversations ||--o| conversation_context : "has"
    conversations ||--o{ action_approvals : "has"
    conversations ||--o{ attachments : "has (future)"
    messages ||--o{ message_parts : "has"
    agent_runs ||--o{ tool_executions : "has"
    agent_runs ||--o{ action_approvals : "may raise"
    agent_runs ||--|| messages : "user_message_id"
    agent_runs |o--o| messages : "assistant_message_id"

    conversations {
        uuid id PK
        text user_id
        text title
        text title_source
        text status
        timestamptz last_message_at
        int message_count
    }
    messages {
        uuid id PK
        uuid conversation_id FK
        text user_id
        text role
        uuid run_id
        int seq
        text status
    }
    message_parts {
        uuid id PK
        uuid message_id FK
        uuid conversation_id FK
        int ordinal
        text part_type
        smallint schema_version
        text visibility
        jsonb payload
    }
    agent_runs {
        uuid id PK
        uuid conversation_id FK
        text user_id
        uuid user_message_id FK
        uuid assistant_message_id FK
        uuid idempotency_key
        text state
        text phase
        bigint cost_micros
    }
    tool_executions {
        uuid id PK
        uuid run_id FK
        text tool_name
        smallint attempt
        text status
        jsonb input
        jsonb output_summary
    }
    conversation_context {
        uuid conversation_id PK
        text user_id
        text location_mode
        text area_slug
        numeric lat
        numeric lng
        text summary
    }
    action_approvals {
        uuid id PK
        uuid run_id FK
        uuid conversation_id FK
        text action_type
        text status
        timestamptz expires_at
    }
    attachments {
        uuid id PK
        uuid conversation_id FK
        uuid message_id FK
        text kind
    }
```

`user_id` is on most tables as plain `text`. It is not drawn as a relationship because there is none.

## 3. Conventions [PROPOSED]

- **Naming.** Tables are plural `snake_case` in schema `ai`. Constraints use a naming convention (see [§6](#6-sqlalchemy-models-proposed)) so Alembic autogenerate is stable: `pk_`, `fk_`, `uq_`, `ix_`, `ck_`.
- **`user_id` everywhere.** Every table a user can reach through an API carries `user_id text NOT NULL` (`conversations`, `messages`, `message_parts`, `agent_runs`, `conversation_context`, `action_approvals`). It is denormalised on purpose. Every FastAPI query filters by it, so a wrong id fails closed with 404 ([README: FastAPI internal API](./README.md#fastapi-internal-api-called-only-by-nestjs)). `tool_executions` has no `user_id`: only the run manager writes it, and no API returns it.
- **Cascade direction.** `ON DELETE CASCADE` runs from `conversations` down to every child. Deleting one `conversations` row removes its messages, parts, runs, tool executions, context, approvals and attachments in one statement.
- **Foreign keys stay inside `ai`.** Every FK below points to another `ai` table.
- **Timestamps.** `created_at timestamptz NOT NULL DEFAULT now()`. `updated_at` is set by the application (SQLAlchemy `onupdate`), not by a trigger.
- **No triggers, no views, no stored procedures.** All logic is in Python, so one language holds the rules.
- **Size guard.** `message_parts.payload` has a `CHECK (pg_column_size(payload) <= 262144)` (256 KiB). [OPEN: measure real payloads in Phase 4 and tune.]

## 4. Tables

### 4.1 `ai.conversations` [PROPOSED]

Purpose: one chat thread of one user. It is the root of every delete.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | no | none | PK, uuidv7 from Python |
| `user_id` | `text` | no | none | `User.id` (cuid) from the assertion `sub`. No FK |
| `title` | `text` | yes | none | 1 to 80 characters when set |
| `title_source` | `text` | no | `'auto'` | `auto` (first words of the first message) or `user` (renamed). `model` is allowed by the CHECK for when [README open question 10](./README.md#open-questions) changes |
| `status` | `text` | no | `'active'` | `active` or `archived` |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Set on rename, archive, new message |
| `last_message_at` | `timestamptz` | no | `now()` | Equals `created_at` until the first message. Sort key for the list |
| `message_count` | `integer` | no | `0` | Also the **sequence allocator** for `messages.seq` (see [§4.2](#42-aimessages-proposed)) |

- **PK:** `pk_conversations (id)`.
- **FKs:** none.
- **Unique:** none.
- **CHECKs:** `ck_conversations_status (status IN ('active','archived'))`, `ck_conversations_title_source (title_source IN ('auto','user','model'))`, `ck_conversations_title_len (title IS NULL OR char_length(title) BETWEEN 1 AND 80)`, `ck_conversations_message_count (message_count >= 0)`.
- **Indexes:**
  - `ix_conversations_user_status_activity (user_id, status, last_message_at DESC, id DESC)`: the list route (`GET /ai/conversations?status=`) and its cursor.
- **Relationships:** one to many with `messages`, `message_parts`, `agent_runs`; one to one with `conversation_context`.
- **Retention:** until the user deletes it, deletes all, or deletes the account ([ADR-074](../../decisions/ADR-074.md)). No time-based expiry.
- **List cursor.** The cursor is opaque base64url of `{ "a": <last_message_at ISO>, "i": <id> }`, so the keyset `(last_message_at, id) < (a, i)` stays stable even when the last row of the previous page is deleted. NestJS never decodes it ([nestjs-api-specification.md](./nestjs-api-specification.md)).

### 4.2 `ai.messages` [PROPOSED]

Purpose: one turn side: the user's message, or the assistant's reply. The content is in `message_parts`, never in this row.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | no | none | PK |
| `conversation_id` | `uuid` | no | none | FK to `ai.conversations(id)` ON DELETE CASCADE |
| `user_id` | `text` | no | none | Denormalised for scoping |
| `role` | `text` | no | none | `user` or `assistant` |
| `run_id` | `uuid` | yes | none | The run this message belongs to. **No FK** (see below) |
| `seq` | `integer` | no | none | Per-conversation order, starting at 1 |
| `status` | `text` | no | `'complete'` | `complete`, `partial` or `failed` |
| `created_at` | `timestamptz` | no | `now()` | |

- **PK:** `pk_messages (id)`.
- **FK:** `fk_messages_conversation_id` to `ai.conversations(id)` ON DELETE CASCADE.
- **Unique:** `uq_messages_conversation_seq (conversation_id, seq)`. This index also serves "messages of a conversation in order" and the `beforeMessageId` page.
- **CHECKs:** `ck_messages_role (role IN ('user','assistant'))`, `ck_messages_status (status IN ('complete','partial','failed'))`, `ck_messages_seq (seq >= 1)`.
- **Indexes:** the unique index above. `ix_messages_run_id (run_id) WHERE run_id IS NOT NULL` for "messages of a run".
- **Why `run_id` has no FK.** `agent_runs.user_message_id` and `assistant_message_id` already point to `messages`. A second key back would be a cycle. The run manager writes both sides in one transaction, and a test checks that no `messages.run_id` is orphaned.
- **How `seq` is allocated.** In one transaction: `UPDATE ai.conversations SET message_count = message_count + 1, last_message_at = now(), updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING message_count`. The returned value is the new `seq`. The row lock serialises concurrent writers, so `seq` is gapless and unique without a sequence object. Messages are never deleted one by one, so gaps can't appear later.
- **Status values.** A user message is `complete` when stored. The assistant message is created at run start with `status = 'partial'` (so `agent_runs.assistant_message_id` is known). It becomes `complete` when the run completes, `failed` when the run fails with nothing to show, and stays `partial` when the run is `cancelled` or `interrupted` or ends with partial results.
- **Retention:** same as the conversation. Messages are never edited or deleted one by one.

### 4.3 `ai.message_parts` [PROPOSED]

Purpose: the typed content of a message. Not one JSON blob: one row per part, each with its own type and schema version.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | no | none | PK |
| `message_id` | `uuid` | no | none | FK to `ai.messages(id)` ON DELETE CASCADE |
| `conversation_id` | `uuid` | no | none | FK to `ai.conversations(id)` ON DELETE CASCADE. Denormalised so one index serves the delete cascade and history reads |
| `user_id` | `text` | no | none | Denormalised for scoping |
| `ordinal` | `integer` | no | none | Position inside the message, from 0 |
| `part_type` | `text` | no | none | One of the 12 types in the README list |
| `schema_version` | `smallint` | no | `1` | Version of the payload schema for this `part_type` |
| `visibility` | `text` | no | `'user'` | `user` or `internal` |
| `payload` | `jsonb` | no | none | A JSON object, validated by the Pydantic model for (`part_type`, `schema_version`) before insert |
| `created_at` | `timestamptz` | no | `now()` | |

- **PK:** `pk_message_parts (id)`.
- **FKs:** `fk_message_parts_message_id` to `ai.messages(id)` CASCADE; `fk_message_parts_conversation_id` to `ai.conversations(id)` CASCADE.
- **Unique:** `uq_message_parts_message_ordinal (message_id, ordinal)`.
- **CHECKs:**
  - `ck_message_parts_part_type (part_type IN ('text','status','tool_call','tool_result','place_cards','product_cards','map','comparison','action_proposal','clarification','notice','error'))`.
  - `ck_message_parts_visibility (visibility IN ('user','internal'))`.
  - `ck_message_parts_internal_types (part_type NOT IN ('tool_call','tool_result') OR visibility = 'internal')`: a tool part can never be `user`.
  - `ck_message_parts_schema_version (schema_version >= 1)`.
  - `ck_message_parts_payload_object (jsonb_typeof(payload) = 'object')`.
  - `ck_message_parts_payload_size (pg_column_size(payload) <= 262144)`.
- **Indexes:** the unique index serves "parts of these messages in order" (`WHERE message_id = ANY($1) ORDER BY message_id, ordinal`). `ix_message_parts_conversation_id (conversation_id)` serves the cascade.
- **No GIN index on `payload`.** Nothing queries inside payloads. Add one only with a real query that needs it.
- **What each type stores.** The payload shapes are in [streaming-protocol.md](./streaming-protocol.md) (the same models are used on the wire). Three rules apply here:
  1. `text` holds the final text only, never the `message.delta` chunks.
  2. `tool_call` and `tool_result` are `internal`. They hold the sanitised summary and the `tool_executions.id`, not the raw tool output ([§4.5](#45-aitool_executions-proposed)). They are never sent to the app.
  3. `status` parts are not stored in v1: statuses are events only. The type exists in the CHECK so a later version can store them without a migration.
- **Place snapshot.** `place_cards` stores the place id plus the display fields the user saw (name, category slug, distance in km at that time). The app can show the card from the snapshot and refresh details by id. A stored `distanceKm` reveals the user's rough position relative to a public place, at 0.1 km steps. This is accepted and listed in [security-and-permissions.md](./security-and-permissions.md#9-privacy-proposed).
- **Retention:** same as the conversation.

### 4.4 `ai.agent_runs` [PROPOSED]

Purpose: one execution of the agent for one user message. It holds state, limits used and cost.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | no | none | PK. This is the `runId` on the wire |
| `conversation_id` | `uuid` | no | none | FK to `ai.conversations(id)` CASCADE |
| `user_id` | `text` | no | none | |
| `user_message_id` | `uuid` | no | none | FK to `ai.messages(id)` CASCADE |
| `assistant_message_id` | `uuid` | yes | none | FK to `ai.messages(id)` ON DELETE SET NULL |
| `idempotency_key` | `uuid` | no | none | From the `Idempotency-Key` header |
| `request_hash` | `text` | no | none | SHA-256 hex of the canonical request body (`text`, `location`, `clientContext`). Detects a reused key with a different body |
| `state` | `text` | no | `'queued'` | The 7 run states in the README |
| `phase` | `text` | yes | none | The 6 agent phases in the README. Null while `queued` |
| `created_at` | `timestamptz` | no | `now()` | Accepted time |
| `started_at` | `timestamptz` | yes | none | Set on `running` |
| `finished_at` | `timestamptz` | yes | none | Set on any terminal state |
| `deadline_at` | `timestamptz` | no | none | `created_at + AI_RUN_DEADLINE_S` |
| `failure_reason` | `text` | yes | none | Set when `failed`. The values are the `run.failed` reasons in [streaming-protocol.md](./streaming-protocol.md); no CHECK, so adding a reason needs no migration |
| `limit_hit` | `text` | yes | none | The limit a run ended on, if any: `iterations`, `tool_calls`, `tokens`, `cost`, `deadline` ([agent-runtime.md § 5](./agent-runtime.md)). CHECK on those values |
| `planning_iterations` | `smallint` | no | `0` | Counts against `AI_MAX_PLANNING_ITERATIONS` |
| `tool_calls` | `smallint` | no | `0` | Counts against `AI_MAX_TOOL_CALLS` |
| `input_tokens` | `integer` | no | `0` | Sum over model calls |
| `output_tokens` | `integer` | no | `0` | Sum over model calls |
| `cost_micros` | `bigint` | no | `0` | USD micro-units, estimated from provider usage |
| `model_route` | `jsonb` | yes | none | Summary: provider and model name per call kind, and whether a fallback was used. No prompts |
| `last_event_seq` | `integer` | no | `0` | Highest SSE `seq` emitted. Lets a restarted service report where a run stopped |
| `request_id` | `text` | yes | none | The `X-Request-Id`, for correlation only |

- **PK:** `pk_agent_runs (id)`.
- **FKs:** `fk_agent_runs_conversation_id` CASCADE; `fk_agent_runs_user_message_id` CASCADE; `fk_agent_runs_assistant_message_id` SET NULL.
- **Unique:**
  - `uq_agent_runs_user_idempotency (user_id, idempotency_key)`: scope is the user ([README](./README.md#public-routes-nestjs-mobile-facing)).
  - **One active run per conversation**, a partial unique index:
    ```sql
    CREATE UNIQUE INDEX uq_agent_runs_one_active_per_conversation
      ON ai.agent_runs (conversation_id)
      WHERE state IN ('queued', 'running', 'awaiting_approval');
    ```
    A second insert fails with a unique violation, which FastAPI maps to **409 `AI_RUN_ACTIVE`**. The index closes the race that an application check can't.
- **CHECKs:**
  - `ck_agent_runs_state (state IN ('queued','running','awaiting_approval','completed','failed','cancelled','interrupted'))`.
  - `ck_agent_runs_phase (phase IS NULL OR phase IN ('understanding','retrieving_context','planning','executing_tools','evaluating','responding'))`.
  - `ck_agent_runs_terminal_finished ((state IN ('completed','failed','cancelled','interrupted')) = (finished_at IS NOT NULL))`: a run is finished exactly when it is terminal.
  - `ck_agent_runs_counters (planning_iterations >= 0 AND tool_calls >= 0 AND input_tokens >= 0 AND output_tokens >= 0 AND cost_micros >= 0 AND last_event_seq >= 0)`.
- **Indexes:**
  - `ix_agent_runs_user_active (user_id) WHERE state IN ('queued','running','awaiting_approval')`: counts for `AI_MAX_ACTIVE_RUNS_PER_USER`.
  - `ix_agent_runs_active_sweep (state) WHERE state IN ('queued','running','awaiting_approval')`: the startup sweep that marks lost runs `interrupted`.
  - `ix_agent_runs_conversation_created (conversation_id, created_at DESC)`: runs of a conversation.
  - `ix_agent_runs_user_created (user_id, created_at DESC)`: usage reports and a recompute fallback for the daily caps.
  - `ix_agent_runs_user_message (user_message_id)`: serves the cascade from `messages`.
- **Idempotency retention.** The key lives as long as the run row, that is, as long as the conversation. Deleting the conversation deletes the key. A replay then gets 404 for the conversation, which is correct.
- **Daily caps are not computed from this table.** A user could delete a conversation to erase its runs and reset a `SUM(cost_micros)`. The daily message and cost caps are Redis counters (`ai:budget:<userId>:<yyyymmdd>`), owned by [fastapi-service-specification.md](./fastapi-service-specification.md). This table is only the fallback when Redis loses the counter. [OPEN: accept the fallback, or keep a minimal `ai.usage_daily (user_id, day, messages, cost_micros)` that survives conversation deletes. It would be a new table that links a user to usage, so it needs a founder decision under ADR-074.]
- **Retention:** same as the conversation.

### 4.5 `ai.tool_executions` [PROPOSED]

Purpose: one attempt of one tool call. It is the audit and debugging record of what the agent did, and the source for metrics.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | no | none | PK. This is the `toolExecutionId` in logs |
| `run_id` | `uuid` | no | none | FK to `ai.agent_runs(id)` CASCADE |
| `tool_call_id` | `text` | no | none | Id the runtime gives each logical call. Retries share it, so (`run_id`, `tool_call_id`) groups attempts |
| `tool_name` | `text` | no | none | `places.search`, and so on. No CHECK, because the registry validates it and the tool set grows |
| `iteration` | `smallint` | no | none | The planning iteration that issued the call, from 1 |
| `attempt` | `smallint` | no | `1` | 1 for the first try, up to `1 + AI_TOOL_MAX_RETRIES` |
| `status` | `text` | no | `'started'` | `started`, `succeeded`, `failed`, `timed_out`, `cancelled` |
| `input` | `jsonb` | no | none | **Sanitised** input (see below) |
| `output_summary` | `jsonb` | yes | none | **Summary** of the output (see below). Null until finished |
| `error_code` | `text` | yes | none | One of the tool error types in [tool-contracts.md](./tool-contracts.md), when `failed` or `timed_out` |
| `started_at` | `timestamptz` | no | `now()` | |
| `finished_at` | `timestamptz` | yes | none | |
| `latency_ms` | `integer` | yes | none | |

- **PK:** `pk_tool_executions (id)`.
- **FK:** `fk_tool_executions_run_id` to `ai.agent_runs(id)` CASCADE.
- **Unique:** `uq_tool_executions_call_attempt (run_id, tool_call_id, attempt)`.
- **CHECKs:** `ck_tool_executions_status (status IN ('started','succeeded','failed','timed_out','cancelled'))`, `ck_tool_executions_attempt (attempt >= 1)`, `ck_tool_executions_iteration (iteration >= 1)`, `ck_tool_executions_latency (latency_ms IS NULL OR latency_ms >= 0)`, `ck_tool_executions_finished ((status = 'started') = (finished_at IS NULL))`.
- **Indexes:** the unique index serves "executions of a run". `ix_tool_executions_tool_started (tool_name, started_at DESC)` serves failure-rate and latency reports.
- **Retention:** same as the conversation (cascade through the run). The record is the sanitised form below, so keeping it is within ADR-074.

**What `input` stores.** Only the tool's input fields from [tool-contracts.md](./tool-contracts.md), after these rules:

| Field kind | Rule |
| :--- | :--- |
| `lat`, `lng` | Rounded to **3 decimals** (about 110 m) before storing. The tool call itself uses full precision from memory only |
| `q` (search words) | Stored as sent, trimmed. It comes from the user's own message, which is also stored. It is never logged |
| Slugs, `openNow`, `radiusKm`, `limit`, `page` | Stored as sent |
| Place ids | Stored as sent |

**What `output_summary` stores.** Counts and ids, never place content:

| Stored | Example |
| :--- | :--- |
| `resultCount`, `total`, `hasMore`, `usedLocation` | `{ "resultCount": 7, "total": 7, "usedLocation": true }` |
| `placeIds` (at most 50) | the ids returned, so a run can be replayed and grounding can be audited |
| `truncated` flags | whether the model-facing projection cut the list |
| `upstreamStatus` | the HTTP status NestJS answered |

**What is never stored in the database** (all tables, any column):

- Full-precision coordinates. Only the 3-decimal rounding in `tool_executions.input` and `conversation_context`.
- The user's JWT, the assertion, the tool token, any secret or provider key.
- The model's chain of thought or raw reasoning, and full prompts. (The system prompt is code. The user and assistant text is the stored conversation.)
- Raw tool output bodies, and any field the public place read does not return. Staff-only fields never reach the agent at all ([tool-contracts.md](./tool-contracts.md#8-output-projection-and-untrusted-text-proposed)).
- Phone numbers of the **user**. (Place phones are public data and appear only inside `place_cards` snapshots if the card shows them.)
- Device ids, IP addresses, push tokens, advertising ids.

### 4.6 `ai.conversation_context` [PROPOSED]

Purpose: the small durable state the agent needs to continue a conversation: where the user is (coarsely), the language, and a rolling summary of old turns. One row per conversation.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `conversation_id` | `uuid` | no | none | PK and FK to `ai.conversations(id)` CASCADE |
| `user_id` | `text` | no | none | |
| `location_mode` | `text` | no | `'none'` | `none`, `gps` or `area` |
| `area_slug` | `text` | yes | none | A managed `Area.slug`, when `location_mode = 'area'` |
| `lat` | `numeric(7,3)` | yes | none | **Rounded to 3 decimals** (about 110 m). Only when `gps` |
| `lng` | `numeric(7,3)` | yes | none | Same |
| `location_updated_at` | `timestamptz` | yes | none | When the app last sent a location |
| `locale` | `text` | no | `'ar'` | `ar` or `en` |
| `summary` | `text` | yes | none | Rolling summary of older turns, written by the context manager |
| `summary_upto_message_seq` | `integer` | no | `0` | Highest `messages.seq` the summary covers |
| `updated_at` | `timestamptz` | no | `now()` | |
| `schema_version` | `smallint` | no | `1` | Version of the summary format |

- **PK:** `pk_conversation_context (conversation_id)`. **FK:** `fk_conversation_context_conversation_id` to `ai.conversations(id)` CASCADE.
- **CHECKs:**
  - `ck_conversation_context_mode (location_mode IN ('none','gps','area'))`.
  - `ck_conversation_context_locale (locale IN ('ar','en'))`.
  - `ck_conversation_context_gps ((location_mode = 'gps') = (lat IS NOT NULL AND lng IS NOT NULL))`.
  - `ck_conversation_context_area ((location_mode = 'area') = (area_slug IS NOT NULL))`.
  - `ck_conversation_context_range (lat IS NULL OR (lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180))`.
  - `ck_conversation_context_area_slug (area_slug IS NULL OR area_slug ~ '^[a-z][a-z0-9-]{1,39}$')`: the same pattern as the NestJS `area` DTO.
  - `ck_conversation_context_summary_seq (summary_upto_message_seq >= 0)`.
- **Indexes:** the PK only.
- **Location rule.** The precise fix from the app lives only in memory for the run ([ADR-071](../../decisions/ADR-071.md)). The row keeps the 3-decimal rounding as a convenience for a follow-up ("and cheaper ones?") sent without a new fix. The runtime treats the stored point as stale after a time set in [location-and-search.md](./location-and-search.md) and asks the app for a fresh one.
- **Minimisation job** [PROPOSED]: a FastAPI job clears `lat`, `lng` and `location_updated_at` (and sets `location_mode = 'none'`) on rows whose `location_updated_at` is older than 24 hours. The text of the conversation is untouched. [OPEN: 24 h is a proposal.]
- **Retention:** the row lives with the conversation. The coordinates live at most the time above.

### 4.7 `ai.action_approvals` [PROPOSED, unused in v1]

Purpose: a server-side action the agent proposed that needs the user's explicit approval before NestJS runs it. **No v1 tool uses it.** It exists so the `awaiting_approval` state and the `approval.required` event have a tested home when a sensitive action is added ([tool-contracts.md](./tool-contracts.md#9-client-actions-and-approvals-proposed-phase-6)). The table is created in the first migration so the run state machine can be tested end to end.

| Column | PG type | Null | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | no | none | PK |
| `run_id` | `uuid` | no | none | FK to `ai.agent_runs(id)` CASCADE |
| `conversation_id` | `uuid` | no | none | FK to `ai.conversations(id)` CASCADE |
| `user_id` | `text` | no | none | |
| `action_type` | `text` | no | none | Registry name of the action. No CHECK |
| `payload` | `jsonb` | no | none | The proposed action, sanitised like tool inputs |
| `status` | `text` | no | `'pending'` | `pending`, `approved`, `rejected`, `expired`, `executed`, `failed` |
| `expires_at` | `timestamptz` | no | none | A pending approval can't outlive its run deadline plus a grace set per action |
| `decided_at` | `timestamptz` | yes | none | |
| `result` | `jsonb` | yes | none | What NestJS answered when it executed. This is the source of truth for the outcome |
| `created_at` | `timestamptz` | no | `now()` | |

- **PK:** `pk_action_approvals (id)`. **FKs:** run and conversation, both CASCADE.
- **CHECKs:** `ck_action_approvals_status (status IN ('pending','approved','rejected','expired','executed','failed'))`, `ck_action_approvals_payload_object (jsonb_typeof(payload) = 'object')`, `ck_action_approvals_decided (status <> 'pending' OR decided_at IS NULL)` (a pending approval has no decision time).
- **Indexes:** `ix_action_approvals_run (run_id)`; `ix_action_approvals_pending_expiry (expires_at) WHERE status = 'pending'` for the expiry sweep; `ix_action_approvals_conversation (conversation_id)` for the cascade.
- **Retention:** same as the conversation.

### 4.8 `ai.attachments` [FUTURE]

Sketch only. v1 has no images or voice. Do not create this table in v1. It is shown so nothing else blocks it.

| Column | PG type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` | PK |
| `conversation_id` | `uuid` | FK CASCADE |
| `message_id` | `uuid` | FK CASCADE |
| `user_id` | `text` | |
| `kind` | `text` | CHECK `image` or `audio` |
| `storage_key` | `text` | Object key in a private R2 bucket. Never a public URL |
| `mime_type` | `text` | |
| `size_bytes` | `bigint` | |
| `sha256` | `text` | |
| `status` | `text` | `uploaded`, `scanned`, `rejected` |
| `created_at` | `timestamptz` | |

Deleting an attachment row must also delete the object. That is a second system, so it needs its own deletion ordering when built.

## 5. Part schema versioning [PROPOSED]

The rule: **a stored payload is never rewritten.** Old conversations stay renderable because readers learn to read old versions, not because rows are migrated.

1. **Registry.** `services/ai/app/contracts/parts.py` holds a registry keyed by (`part_type`, `schema_version`) to a Pydantic v2 model:

   ```python
   from collections.abc import Callable
   from typing import Any, Final, Literal

   from pydantic import BaseModel, ConfigDict, Field

   PartType = Literal[
       "text", "status", "tool_call", "tool_result", "place_cards", "product_cards",
       "map", "comparison", "action_proposal", "clarification", "notice", "error",
   ]


   class PartPayload(BaseModel):
       model_config = ConfigDict(extra="forbid", frozen=True)
       # Every payload carries a plain-text fallback, written in the user's locale
       # at write time. An app that can't render the part still shows this.
       fallback_text: str | None = Field(default=None, alias="fallbackText", max_length=500)


   class TextPartV1(PartPayload):
       text: str = Field(min_length=1, max_length=8000)


   PART_MODELS: Final[dict[tuple[PartType, int], type[PartPayload]]] = {
       ("text", 1): TextPartV1,
       # ("place_cards", 1): PlaceCardsPartV1, ... one line per version
   }

   # Upcasters move a payload dict from version N to N + 1. Pure functions, no I/O.
   UPCASTERS: Final[dict[tuple[PartType, int], Callable[[dict[str, Any]], dict[str, Any]]]] = {}

   LATEST: Final[dict[PartType, int]] = {"text": 1}
   ```

2. **Writing.** Always at `LATEST[part_type]`. The model validates the payload before the insert. `extra="forbid"` on write catches a typo. The insert stores `schema_version`.
3. **Additive evolution.** A new version may add optional fields and may add new enum values to fields the app already treats as open. It must not rename, retype or remove a field. A change that can't be additive makes a new version with an upcaster.
4. **Reading.** FastAPI reads a row with the model for its stored version, then applies upcasters up to `LATEST`. The result is a payload in the latest shape. The same function serves history reads and the `workspace.updated` event.
5. **The app declares what it can render.** The app sends the highest version it supports per part type in a request header `X-AI-Part-Versions: text=1,place_cards=1,map=1` ([PROPOSED] header; NestJS forwards it unchanged on `GET /ai/conversations/:id` and on the message and resume routes). A missing type means version 1. FastAPI sends each part at `min(stored_latest, app_max)`:
   - If a **downcaster** exists for that pair, it runs. Downcasters are optional and only written for a version that must still serve old installed apps.
   - If none exists, FastAPI sends the part as `{ "partType": "notice", "schemaVersion": 1, "payload": { "fallbackText": "…" } }`, using the stored `fallbackText`. The user sees text instead of a card. Nothing crashes.
6. **Unknown part type** (a future type reaching an old app): the app renders `fallbackText` if present and skips the part otherwise ([expo-workspace-integration.md](./expo-workspace-integration.md)).
7. **Tests.** A golden file per (`part_type`, `schema_version`) lives in `services/ai/tests/golden/parts/`. CI checks that every golden file still validates and upcasts, and that the exported JSON Schema matches `packages/types/src/ai/` ([README layout](./README.md#repository-layout)). Removing a golden file needs an explicit reason in the PR.

`conversation_context.schema_version` follows the same rules for the summary format.

## 6. SQLAlchemy models [PROPOSED]

Rules: SQLAlchemy 2 typed models, `Mapped[]` and `mapped_column`, async engine with `asyncpg`, every table in schema `ai` through `MetaData(schema="ai")`. Models are persistence objects only. The Pydantic contracts are separate (see [fastapi-service-specification.md](./fastapi-service-specification.md)).

```python
# services/ai/app/db/base.py
import uuid
from datetime import datetime

from sqlalchemy import MetaData, TIMESTAMP, func
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from uuid_utils.compat import uuid7  # RFC 9562 uuidv7; swap for uuid.uuid7 on Python 3.14+

NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(schema="ai", naming_convention=NAMING_CONVENTION)


def new_id() -> uuid.UUID:
    return uuid7()


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
```

```python
# services/ai/app/db/models/conversation.py
import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, SmallInteger, Text, TIMESTAMP, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, new_id


class Conversation(TimestampMixin, Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint("status IN ('active','archived')", name="status"),
        CheckConstraint("title_source IN ('auto','user','model')", name="title_source"),
        CheckConstraint("title IS NULL OR char_length(title) BETWEEN 1 AND 80", name="title_len"),
        CheckConstraint("message_count >= 0", name="message_count"),
        Index("ix_conversations_user_status_activity", "user_id", "status",
              text("last_message_at DESC"), text("id DESC")),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str | None] = mapped_column(Text)
    title_source: Mapped[str] = mapped_column(Text, nullable=False, server_default="auto")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    last_message_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    message_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")

    # passive_deletes: the database cascades; the ORM must not load children to delete them.
    messages: Mapped[list["Message"]] = relationship(
        back_populates="conversation", passive_deletes=True, order_by="Message.seq"
    )


class Message(TimestampMixin, Base):
    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint("role IN ('user','assistant')", name="role"),
        CheckConstraint("status IN ('complete','partial','failed')", name="status"),
        CheckConstraint("seq >= 1", name="seq"),
        Index("uq_messages_conversation_seq", "conversation_id", "seq", unique=True),
        Index("ix_messages_run_id", "run_id", postgresql_where=text("run_id IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=new_id)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.conversations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    run_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True))  # no FK: see database-design.md 4.2
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="complete")

    conversation: Mapped[Conversation] = relationship(back_populates="messages")
    parts: Mapped[list["MessagePart"]] = relationship(
        back_populates="message", passive_deletes=True, order_by="MessagePart.ordinal"
    )


class MessagePart(TimestampMixin, Base):
    __tablename__ = "message_parts"
    __table_args__ = (
        CheckConstraint(
            "part_type IN ('text','status','tool_call','tool_result','place_cards','product_cards',"
            "'map','comparison','action_proposal','clarification','notice','error')",
            name="part_type",
        ),
        CheckConstraint("visibility IN ('user','internal')", name="visibility"),
        CheckConstraint(
            "part_type NOT IN ('tool_call','tool_result') OR visibility = 'internal'",
            name="internal_types",
        ),
        CheckConstraint("schema_version >= 1", name="schema_version"),
        CheckConstraint("jsonb_typeof(payload) = 'object'", name="payload_object"),
        CheckConstraint("pg_column_size(payload) <= 262144", name="payload_size"),
        Index("uq_message_parts_message_ordinal", "message_id", "ordinal", unique=True),
        Index("ix_message_parts_conversation_id", "conversation_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=new_id)
    message_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.messages.id", ondelete="CASCADE"), nullable=False
    )
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.conversations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    ordinal: Mapped[int] = mapped_column(Integer, nullable=False)
    part_type: Mapped[str] = mapped_column(Text, nullable=False)
    schema_version: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="1")
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="user")
    payload: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False)

    message: Mapped[Message] = relationship(back_populates="parts")
```

```python
# services/ai/app/db/models/run.py
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, Integer, SmallInteger, Text, TIMESTAMP, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, new_id

ACTIVE_STATES = "state IN ('queued','running','awaiting_approval')"


class AgentRun(TimestampMixin, Base):
    __tablename__ = "agent_runs"
    __table_args__ = (
        CheckConstraint(
            "state IN ('queued','running','awaiting_approval','completed','failed','cancelled','interrupted')",
            name="state",
        ),
        CheckConstraint(
            "phase IS NULL OR phase IN ('understanding','retrieving_context','planning',"
            "'executing_tools','evaluating','responding')",
            name="phase",
        ),
        CheckConstraint(
            "(state IN ('completed','failed','cancelled','interrupted')) = (finished_at IS NOT NULL)",
            name="terminal_finished",
        ),
        CheckConstraint(
            "planning_iterations >= 0 AND tool_calls >= 0 AND input_tokens >= 0 AND output_tokens >= 0 "
            "AND cost_micros >= 0 AND last_event_seq >= 0",
            name="counters",
        ),
        Index("uq_agent_runs_user_idempotency", "user_id", "idempotency_key", unique=True),
        Index("uq_agent_runs_one_active_per_conversation", "conversation_id",
              unique=True, postgresql_where=text(ACTIVE_STATES)),
        Index("ix_agent_runs_user_active", "user_id", postgresql_where=text(ACTIVE_STATES)),
        Index("ix_agent_runs_active_sweep", "state", postgresql_where=text(ACTIVE_STATES)),
        Index("ix_agent_runs_conversation_created", "conversation_id", text("created_at DESC")),
        Index("ix_agent_runs_user_created", "user_id", text("created_at DESC")),
        Index("ix_agent_runs_user_message", "user_message_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=new_id)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.conversations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_message_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.messages.id", ondelete="CASCADE"), nullable=False
    )
    assistant_message_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("ai.messages.id", ondelete="SET NULL")
    )
    idempotency_key: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    request_hash: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, server_default="queued")
    phase: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    deadline_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(Text)
    limit_hit: Mapped[str | None] = mapped_column(Text)
    planning_iterations: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="0")
    tool_calls: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="0")
    input_tokens: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    output_tokens: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    cost_micros: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default="0")
    model_route: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    last_event_seq: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    request_id: Mapped[str | None] = mapped_column(Text)
```

Rules for the session layer ([fastapi-service-specification.md](./fastapi-service-specification.md) owns the code):

- A repository takes `user_id` as a required argument on every method. There is no repository method that reads by id alone.
- A session is opened for one short unit of work and closed. **No connection is held while the run awaits a model or a tool** (see [§8](#8-connection-pools-proposed)).
- All times are set by the database (`now()`) or by an injected clock in tests.

## 7. Alembic [EXISTING for the baseline; tables PROPOSED]

Built in Phase 1: `services/ai/migrations/env.py` (as below, but imports `app.persistence.db`, runs `SET lock_timeout`, creates schema `ai` if `roles.sql` was skipped, and refuses offline mode) and `0001_baseline` (creates **no tables**: it comments the schema and revokes `ai_app` on `ai.alembic_version`). Phase 2 added `0002_runtime_tables` (`conversations`, `messages`, `agent_runs`, `tool_executions`, written by hand after autogenerate, as §4.1, 4.2, 4.4, 4.5; `message_parts`, `conversation_context`, `action_approvals` arrive in Phase 4). `ai_app` gets its DML on them through the default privileges of `roles.sql`, with nothing for `PUBLIC`. The roles script is `services/ai/db/roles.sql` and the checks are `services/ai/db/verify_roles.sql`. Changes to section 10 found while running it on Postgres 18 are listed there.


| Item | Decision |
| :--- | :--- |
| Location | `services/ai/migrations/` ([README layout](./README.md#repository-layout)) |
| Version table | `ai.alembic_version`, set with `version_table_schema="ai"`. It never touches `public._prisma_migrations` |
| Scope | `include_schemas=True` plus an `include_name` filter that admits only schema `ai`. Autogenerate can't see `public` |
| Role | `ai_migrator`, over the **direct** (non-pooled) Neon host: `AI_MIGRATION_DATABASE_URL` |
| When | A one-off job before `up`: `docker compose run --rm ai alembic upgrade head`. It follows the same rule as Prisma: **migrate before up** ([deploy order](./infrastructure-and-deployment.md)) |
| Runtime role | `ai_app` has no DDL rights. The service never creates tables |
| Style | One revision per change, written by hand after autogenerate. Constraint names come from the naming convention. Partial indexes and `CHECK` text are reviewed by eye |
| Reversibility | `downgrade()` is written for every revision. A destructive downgrade (drop column) is allowed only in dev |
| Expand and contract | A column is added nullable or with a default (expand), the code is deployed, then a later revision tightens or removes (contract). The service must run against the schema one revision behind, so a rolled-back deploy still works |
| First revision | `0001_initial`: tables of [§4](#4-tables) except `attachments`, all constraints, then `REVOKE ALL ON ai.alembic_version FROM ai_app` |

```python
# services/ai/migrations/env.py (the parts that matter)
import asyncio
import os

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from app.db.base import Base
import app.db.models  # noqa: F401  (registers every model on Base.metadata)

target_metadata = Base.metadata
URL = os.environ["AI_MIGRATION_DATABASE_URL"]


def include_name(name: str | None, type_: str, parent_names: dict[str, str | None]) -> bool:
    if type_ == "schema":
        return name == "ai"
    return True


def do_run(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        version_table="alembic_version",
        version_table_schema="ai",
        include_schemas=True,
        include_name=include_name,
        compare_type=True,
        transaction_per_migration=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    engine = create_async_engine(URL, poolclass=pool.NullPool)
    async with engine.connect() as connection:
        await connection.run_sync(do_run)
    await engine.dispose()


asyncio.run(run_online())
```

Notes:

- `ai_migrator` owns schema `ai`, so the version table and every table belong to it. The default privileges in [§10](#10-roles-and-grants-proposed) give `ai_app` its DML rights on each new table automatically.
- Migrations set `lock_timeout = '5s'` first, so a migration fails fast instead of queueing behind a long query.
- `CREATE INDEX` on a table that already has rows uses `CONCURRENTLY` in a separate, non-transactional revision. v1 tables start empty, so this matters from the second release on.
- A CI job applies `alembic upgrade head`, then `alembic check` (no pending autogenerate diff), then `alembic downgrade base` and `upgrade head` again, against a throwaway database.

### 7.1 Prisma never sees `ai` [EXISTING behaviour, verified in the repo]

- `apps/api/prisma/schema/schema.prisma` declares `datasource db { provider = "postgresql" }` with **no `schemas` list**, and `prisma.config.ts` sets only `url`. Prisma therefore manages the connection's default schema (`public`) and introspects nothing else.
- The CI drift check (`.github/workflows/ci.yml`: `prisma migrate diff --from-config-datasource --to-schema prisma/schema --exit-code --script`) compares `public` only. It runs against a database that only `prisma migrate deploy` built, so `ai` doesn't exist there. If the AI CI job needs the schema, it uses a **separate database** (`hawaleak_ai_test`), never `hawaleak_test`.
- To keep it that way:
  1. Never add `schemas = [...]` to the Prisma datasource, and never add `@@schema` to a model. A review rule and a one-line CI grep enforce it: `grep -rn "@@schema\|schemas *=" apps/api/prisma && exit 1`.
  2. Never create a Prisma model for an `ai` table. A test fails if `Prisma.dmmf` lists a model whose name matches an `ai` table.
  3. Never run `prisma db pull` against Neon with `ai` roles' credentials. It would ignore `ai` anyway, but the rule keeps credentials separate.
- `prisma migrate reset` drops and recreates `public` only. It does not touch `ai`. **Never run it against a shared Neon branch**, for this and every other reason.
- [OPEN] Prisma's behaviour with a second schema present is stated here from its documented defaults. Phase 1 adds a test that creates `ai` in the CI database, runs `migrate deploy` and the drift diff, and expects exit code 0.

## 8. Connection pools [PROPOSED]

| Pool | Role | Endpoint | Used by |
| :--- | :--- | :--- | :--- |
| API pool | the core role | Neon **pooled** host (existing; `@prisma/adapter-pg` default pool) | NestJS |
| AI runtime pool | `ai_app` | Neon **pooled** host (`-pooler`), `AI_DATABASE_URL` | FastAPI requests and runs |
| Migrations | `ai_migrator` | Neon **direct** host, `AI_MIGRATION_DATABASE_URL` | Alembic, one-off |
| Backup | read-only role ([§11](#11-backup-and-recovery-proposed)) | Neon **direct** host | `postgres-backup` |

**Why the pooled host with asyncpg needs care.** The Neon pooled endpoint is PgBouncer in **transaction mode**: a client connection is attached to a server connection only for one transaction. Two things break:

1. **Prepared statements.** asyncpg prepares statements and caches them per connection. In transaction mode the next transaction may land on another server connection, so a cached name may not exist there, and the error is `prepared statement "…" does not exist` or `already exists`. The fix on the SQLAlchemy asyncpg dialect is to turn caching off and to give every prepared statement a unique name:

   ```python
   # services/ai/app/db/engine.py
   from uuid import uuid4

   from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine


   def make_engine(url: str, pool_size: int, max_overflow: int) -> AsyncEngine:
       return create_async_engine(
           url,  # postgresql+asyncpg://ai_app:…@ep-…-pooler…/neondb?ssl=require
           pool_size=pool_size,
           max_overflow=max_overflow,
           pool_pre_ping=True,
           pool_recycle=1800,
           connect_args={
               "statement_cache_size": 0,             # asyncpg's own cache off
               "prepared_statement_cache_size": 0,    # SQLAlchemy's cache off
               "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4()}__",
               "server_settings": {"application_name": "hawaleak-ai"},
           },
       )
   ```

   [OPEN] Newer PgBouncer versions can support protocol-level prepared statements. If the Neon pooler is confirmed to, caching can be turned back on. Until measured, assume it is off.
2. **Session state.** Anything that lives in a session is lost between transactions: `SET` (use `SET LOCAL` inside a transaction), session advisory locks (use `pg_advisory_xact_lock`), `LISTEN`/`NOTIFY` (not used), temp tables (not used). Nothing in `services/ai` may rely on search path: every table is schema-qualified through `MetaData(schema="ai")`.

**Budget.** Rules, then numbers:

- A run **never holds a connection while it waits** for a model or a tool. Each write is its own short transaction (insert a part, update a counter). A 40 s run needs a connection for only milliseconds at a time. So pool size follows the number of concurrent short writes, not the number of runs.
- Streaming readers (SSE) read from Redis, not from Postgres.
- Two roles mean two PgBouncer pools on Neon (the pooler pools per user and database). The core and the AI service don't share server connections.

| Setting | Starting value | Status |
| :--- | :--- | :--- |
| `ai` pool `pool_size` | 5 | [OPEN: measure] |
| `ai` pool `max_overflow` | 5 | [OPEN: measure] |
| Peak server connections from `ai` through the pooler | at most 10, normally 2 to 3 | [OPEN: measure in Phase 1] |
| Direct connections (migrations, backup) | 1 each, short | [OPEN] |
| Neon free plan connection and compute limit | not measured | [OPEN: [README question 7](./README.md#open-questions)] |

These are starting points, not guarantees. Phase 1 measures idle and peak connections on the Neon dev branch with a load script, and writes the numbers into [testing-and-evaluation.md](./testing-and-evaluation.md). Do not size from this table.

## 9. User references and deletion [PROPOSED]

**How `user_id` works without owning users.**

- `user_id` is `User.id` (a cuid) copied from the assertion `sub`. FastAPI has no table of users and no way to look one up.
- NestJS is the authority. It mints an assertion only for a user whose JWT is valid, whose session is live (the `JwtStrategy` re-checks the session and role on every call) and who isn't deleted. FastAPI trusts the assertion and nothing else.
- So a deleted user can't create new data: NestJS never mints an assertion for them. A run that started before deletion is stopped by the delete call below, and its tool calls fail because `InternalAiGuard` checks that the user still exists and isn't deleted.

**Ordering at account deletion** ([ADR-062](../../decisions/ADR-062.md), `account.service.ts` `deleteAccount`) [CHANGE]:

```mermaid
sequenceDiagram
    participant App as Mobile app
    participant API as NestJS (AccountService)
    participant DB as Neon public schema
    participant AI as FastAPI
    participant AIDB as Neon ai schema

    App->>API: POST /account/delete
    API->>DB: one transaction: tombstone user, revoke sessions
    DB-->>API: commit
    API-->>App: 200 deleted
    API->>AI: DELETE /v1/users/userId/data (assertion for the deleted user)
    AI->>AI: refuse new runs for this user, cancel active runs
    AI->>AIDB: DELETE FROM ai.conversations WHERE user_id = userId
    AIDB-->>AI: cascade done
    AI->>AI: delete Redis event streams of those runs
    AI-->>API: 204
    Note over API,AI: On failure NestJS retries 3 times with backoff, then logs. A daily job repeats the call
```

1. **NestJS commits first.** The account deletion transaction is the real action. It can be refused (staff 403, rider 409, `SOLE_OWNER` 409, wrong password). If FastAPI were called before the commit and the commit then failed, the user would lose their conversations and keep the account.
2. **Then NestJS calls `DELETE /v1/users/{userId}/data`.** `AiGatewayService.deleteUserData(userId)` in `account.service.ts` after the transaction. It mints a normal assertion with `sub = userId` and `sid` of the session that was just revoked. It does not fail the user's request: the account is already gone, and the call is retried.
3. **Retries.** Three attempts, 0.5 s, 1 s, 2 s, inside the request handler's background tail (the response is already sent, or the call is fire-and-wait with a 5 s cap). Failure is logged with the user id and sent to Sentry as a warning.
4. **Reconciliation job** [PROPOSED, NestJS `JobRunner` ([ADR-028](../../decisions/ADR-028.md))]: `ai-user-data-reconcile`, daily. It reads `User` tombstones with `deletedAt` in the last 7 days and calls the same idempotent delete again. FastAPI answers 204 with zero rows when nothing is left. This needs no new table. It also covers a FastAPI outage that outlasts the retries. Disabled when `AI` is off.
5. **Inside FastAPI** the delete does, in order: (a) set a Redis key `ai:user:<userId>:deleted` (TTL 24 h) so any in-flight request for this user is refused; (b) cancel the user's active runs and wait up to 5 s for them to turn terminal; (c) collect the run ids; (d) `DELETE FROM ai.conversations WHERE user_id = $1` (cascade removes everything); (e) delete the Redis streams `ai:run:<runId>:events` for those run ids. The call is idempotent.
6. **`DELETE /ai/conversations` (delete all)** uses the same FastAPI route, without step 4's tombstone and without the Redis user key. `DELETE /ai/conversations/:id` calls `DELETE /v1/conversations/{id}`.
7. **The FastAPI path `userId` must equal the assertion `sub`.** A mismatch is 404. There is no admin or cross-user delete in v1.

## 10. Roles and grants [EXISTING] `services/ai/db/roles.sql`

Changes made when the script was run against local Postgres 18 as a non-superuser `CREATEROLE` owner:

1. Roles are created with `\gexec` (psql does not expand `:'var'` inside `DO $$`).
2. `CREATE SCHEMA ai AUTHORIZATION ai_migrator` needs the owner to be able to SET ROLE to `ai_migrator` (PG 16+). The script wraps the work in one transaction with `GRANT ai_migrator TO CURRENT_USER WITH INHERIT TRUE, SET TRUE` and revokes it before `COMMIT`. The owner role is a psql variable `owner_role` (default `neondb_owner`).
3. `backup_ro` is created when `-v backup_ro_password=` is given. A plain owner could **not** `GRANT pg_read_all_data` locally, so the script falls back to the NOLOGIN role `ai_reader` (SELECT on `public` and `ai`, plus default privileges) granted to `backup_ro`. Whether Neon allows `pg_read_all_data` is still [OPEN] (README question 11); the script handles both.
4. `verify_roles.sql` looks up `ai.alembic_version` by catalog oid, because the owner role has no USAGE on `ai` and a name lookup fails.
5. The `public."User"` checks run only if the table exists.


**Who runs this.** A one-off, by the founder, in the **Neon SQL editor**, once per Neon branch (production, dev), connected as the project owner role (`neondb_owner`). It is documented in [infrastructure-and-deployment.md](./infrastructure-and-deployment.md). It is idempotent. The file is `services/ai/db/roles.sql`, passwords come from psql variables (`psql -v ai_app_password=…`), and the real passwords are generated once and put in the VPS env files and a password manager. CI runs the same file against its throwaway database.

```sql
-- services/ai/db/roles.sql
-- Run as the Neon project owner role. Idempotent.
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_migrator') THEN
    CREATE ROLE ai_migrator LOGIN PASSWORD :'ai_migrator_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_app') THEN
    CREATE ROLE ai_app LOGIN PASSWORD :'ai_app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

-- Schema owned by the migrator. Nobody else gets in by default.
CREATE SCHEMA IF NOT EXISTS ai AUTHORIZATION ai_migrator;
REVOKE ALL ON SCHEMA ai FROM PUBLIC;
GRANT USAGE ON SCHEMA ai TO ai_app;

-- Everything ai_migrator creates later is usable by ai_app: DML only, no DDL.
ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ai_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai
  GRANT USAGE, SELECT ON SEQUENCES TO ai_app;
-- Tables the migrator creates are never readable by PUBLIC.
ALTER DEFAULT PRIVILEGES FOR ROLE ai_migrator IN SCHEMA ai
  REVOKE ALL ON TABLES FROM PUBLIC;

-- Keep both roles out of the core schema.
REVOKE ALL ON SCHEMA public FROM ai_app, ai_migrator;
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM ai_app, ai_migrator;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ai_app, ai_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  REVOKE ALL ON TABLES FROM ai_app, ai_migrator;

-- Cap runaway queries from the runtime role.
ALTER ROLE ai_app SET statement_timeout = '15s';
ALTER ROLE ai_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE ai_migrator SET statement_timeout = '0';
```

What this does and doesn't do:

| Statement | Effect | Honest limit |
| :--- | :--- | :--- |
| `REVOKE ALL ON SCHEMA public FROM ai_app` | Removes grants given to `ai_app` by name | Postgres also has `USAGE` on `public` for the pseudo-role `PUBLIC`. It stays, so `ai_app` can still *name* objects in `public`. What blocks it is that Prisma creates tables with **no grant to `PUBLIC`**, so `ai_app` can't `SELECT` them. [README](./README.md#data-the-ai-schema) says "USAGE revoked on public": this is the accurate form |
| (optional) `REVOKE USAGE ON SCHEMA public FROM PUBLIC` | Closes the gap fully | It can affect PostGIS functions and other roles that rely on `PUBLIC`. **Not applied by default.** [OPEN: test on the Neon dev branch first] |
| The core role gets nothing on `ai` | `neondb_owner` isn't a superuser, so it has no implicit access to objects owned by `ai_migrator` | A project owner on Neon holds `CREATEROLE` and can grant itself access. The guarantee is "no grant by default and no code that reads `ai`", not an impossible-to-bypass wall. [OPEN: give NestJS a non-owner runtime role later] |

**Verification queries** (run after setup, and by the CI job; every one must return `false` or an error as noted):

```sql
SELECT has_schema_privilege('ai_app',        'ai',     'CREATE');                       -- false
SELECT has_schema_privilege('ai_app',        'public', 'CREATE');                       -- false
SELECT has_table_privilege ('ai_app',        'public."User"', 'SELECT');                -- false
SELECT has_table_privilege ('ai_migrator',   'public."User"', 'SELECT');                -- false
SELECT has_schema_privilege('neondb_owner',  'ai',     'USAGE');                        -- false
SELECT has_table_privilege ('ai_app',        'ai.alembic_version', 'UPDATE');           -- false (after 0001)
```

Local development and CI use the same file against the compose `postgres` or the CI service, with `neondb_owner` replaced by the local superuser name through a psql variable.

## 11. Backup and recovery [PROPOSED]

**What exists** ([EXISTING], `docker-compose.yaml`, `.env.backup.example`):

- Neon **PITR** covers the whole database, so it covers `ai` with no change.
- The `postgres-backup` container (`prodrigestivill/postgres-backup-local:18-alpine`) runs `pg_dump` of one database with `POSTGRES_EXTRA_OPTS=-Z6 --no-owner --no-privileges`. A database dump includes **every schema** the connecting role can read. Daily; keeps 7 days, 4 weeks, 6 months.

**Two required changes** [CHANGE]:

1. **The backup role must be able to read `ai`.** The container connects as `neondb_owner` (`.env.backup`). That role has no grant on `ai`, so `pg_dump` fails with `permission denied for table …` and the daily backup stops. Fix: a dedicated read-only role, `backup_ro`, and the container uses it:

   ```sql
   CREATE ROLE backup_ro LOGIN PASSWORD :'backup_ro_password' NOSUPERUSER;
   GRANT pg_read_all_data TO backup_ro;
   ```

   `pg_read_all_data` reads every schema without granting write. This keeps "the core role gets nothing on `ai`". [OPEN: confirm on Neon that the project owner can grant `pg_read_all_data`. If not, create `ai_reader NOLOGIN` with `USAGE` on `ai` and `SELECT` default privileges, plus read on `public`, and grant it to `backup_ro`.] This is part of the Phase 1 acceptance in [implementation-roadmap.md](./implementation-roadmap.md): the first backup after `ai` exists must succeed and contain `ai`.
2. **A restore drill that includes `ai`**, in the same drill as the existing one.

**Restore rules**

| Case | Steps |
| :--- | :--- |
| Neon PITR restore (branch restore) | Restores both schemas to the same instant. `ai.alembic_version` and `public._prisma_migrations` match the data. No extra step. Roles are database-level objects: check `ai_app` and `ai_migrator` still exist |
| Restore from a `pg_dump` file | The dump has **no owners and no grants** (`--no-owner --no-privileges`). After loading: (1) run `roles.sql` (it is idempotent) to recreate roles and default privileges; (2) re-own the objects: `DO $$ DECLARE r record; BEGIN FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='ai' LOOP EXECUTE format('ALTER TABLE ai.%I OWNER TO ai_migrator', r.tablename); END LOOP; END $$;` then `ALTER SCHEMA ai OWNER TO ai_migrator`; (3) `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ai TO ai_app`; (4) run the verification queries of [§10](#10-roles-and-grants-proposed) |
| Order against migrations | Restore data first, then check `alembic current` equals the revision the code expects. If the dump is older than the deployed code, run `alembic upgrade head` (forward only) **before** `up`. If it is newer, redeploy the matching code first |
| Redis | Not restored. Event streams are a 15-minute buffer. After a restore, runs that were active are `interrupted` by the startup sweep, and clients resend with a new `Idempotency-Key` |

**Deleted data comes back from backups.** A user deletes a conversation (hard delete), but the daily dump from yesterday still has it, kept up to 6 months, and PITR keeps history for its window. This is stated on the privacy page ([security-and-permissions.md §9](./security-and-permissions.md#9-privacy-proposed)). After **any** restore, run the replay: NestJS calls `DELETE /v1/users/{userId}/data` for every `User` tombstone with `deletedAt` after the restore point. Deletions of single conversations by a living user can't be replayed, because nothing records them. [OPEN: accept that, or keep a tiny `ai.deleted_conversations (conversation_id uuid, deleted_at)` ledger with no user id. The ledger is cheap and makes the replay complete. Founder decision.]

## 12. Test plan for this document [PROPOSED]

| Test | Where | Checks |
| :--- | :--- | :--- |
| Alembic round trip | CI, throwaway Postgres | `upgrade head`, `alembic check`, `downgrade base`, `upgrade head` |
| Constraints | `services/ai/tests/db/` | Each `CHECK` rejects a bad row. The second active run for a conversation fails. A reused idempotency key fails. `message_parts` with `tool_call` and `visibility='user'` fails |
| Cascade | same | Deleting a conversation leaves zero rows in every child table |
| Scoping | same | Every repository method with another `user_id` returns nothing |
| Enum parity | same | `CHECK` value lists equal the Pydantic `Literal`s |
| Roles | CI, `roles.sql` | The verification queries of [§10](#10-roles-and-grants-proposed) |
| Prisma isolation | CI, API job | Create `ai`, run `migrate deploy` and the drift diff, expect exit 0 |
| Pooler | Phase 1, Neon dev branch | 50 concurrent short transactions through the pooled host with no prepared-statement errors |
| Backup | Phase 1 | `postgres-backup` run contains `ai` tables; restore drill passes |
| Sanitiser | `services/ai/tests/` | A tool input with 6-decimal coordinates is stored with 3; a secret-looking key is dropped |

## 13. Required changes elsewhere [CHANGE]

| Where | Change |
| :--- | :--- |
| `.env.backup` and its example | Use `backup_ro` ([§11](#11-backup-and-recovery-proposed)) |
| `apps/api/src/modules/auth/account.service.ts` | Call `AiGatewayService.deleteUserData` after the transaction ([nestjs-api-specification.md](./nestjs-api-specification.md#12-changes-required-elsewhere-change)) |
| NestJS jobs | Add `ai-user-data-reconcile` |
| CI (`ci.yml`) | A Python job for `services/ai`; a Prisma-isolation grep; a separate database for AI tests |
| `deploy/vps/RUNBOOK.md` and `cd.yml` | Run `roles.sql` once per branch; run `alembic upgrade head` before `up` |
| `docs/ai/` | Add the AI privacy exception (ADR-074) next to ADR-049 |

## 14. As built in Phase 4 [EXISTING] (2026-12-17)

Migration `0003_conversation_tables` creates `ai.message_parts`, `ai.conversation_context` and `ai.action_approvals` exactly as 4.3, 4.6 and 4.7 (no `ordinal >= 0` check was added). The user's own message is stored as a `text` part (`{"text": ...}`) in the same transaction as the run. Assistant parts are written in the run's terminal transaction. `conversation_context` is upserted at admission (point rounded to 3 decimals) and coordinates older than 24 h are cleared by an hourly job. Grants come from `roles.sql` default privileges. `DELETE /v1/users/{userId}/data` deletes `ai.conversations` rows (cascade) and the Redis keys; with `?accountDeleted=true` it also sets the tombstone and removes the cost counters.
