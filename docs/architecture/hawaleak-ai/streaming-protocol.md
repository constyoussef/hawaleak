# Streaming protocol

Status: **Specification, 2026-12-16. Not built.** Covers brief § I. The event
names, the envelope, the `id:` rule, the buffer and the error codes are fixed
in the [README canonical core](./README.md#streaming); this document adds the
payloads, ordering, persistence and client rules. It never redefines the core.
If it disagrees with the README, the README is right.

Related: [nestjs-api-specification.md](./nestjs-api-specification.md) (routes),
[fastapi-service-specification.md](./fastapi-service-specification.md) (run
lifecycle), [expo-workspace-integration.md](./expo-workspace-integration.md)
(the client), [system-architecture.md](./system-architecture.md) (boundaries).

Status tags: **[EXISTING]** in code today. **[PROPOSED]** this design.
**[CHANGE]** a required change to existing code. **[OPEN]** open question.
**[FUTURE]** left out of v1.

## 1. What exists today and what is new

| Item | Status | Detail |
| :--- | :--- | :--- |
| SSE, WebSocket or streaming client in any app | [EXISTING] none | `apps/api` has no SSE or EventEmitter. `apps/mobile` has no streaming client ([README open question 5](./README.md#open-questions)) |
| Response compression in the API | [EXISTING] none | `apps/api/src/main.ts` has no compression middleware. It must stay that way for the two stream routes |
| nginx settings for `api.hawaleak.com` | [EXISTING] default | `deploy/vps/nginx/hawaleak.com.conf` proxies to `127.0.0.1:4700` with no `proxy_buffering` or `proxy_read_timeout` settings. nginx buffers responses by default, which would hold back an SSE stream |
| Stream routes, proxy, Redis buffer | [PROPOSED] | This document |
| nginx location for the two stream routes | [CHANGE] | See [§ 9](#9-proxying-mobile--nestjs--fastapi) |

## 2. Wire format [PROPOSED]

The two stream routes answer `200 text/event-stream; charset=utf-8`:

- `POST /ai/conversations/:conversationId/messages` (sends a message, starts a run).
- `GET /ai/runs/:runId/events` (re-attaches to a run).

Each event is one SSE block:

```text
id: 0192f3c4-7a10-7b2e-9c11-5d0e8a4b6f01:7
event: workspace.updated
data: {"id":"0192f3c4-7a10-7b2e-9c11-5d0e8a4b6f01:7","type":"workspace.updated","runId":"0192f3c4-7a10-7b2e-9c11-5d0e8a4b6f01","conversationId":"0192f3c4-6f00-7c00-8000-1a2b3c4d5e6f","seq":7,"at":"2026-12-16T10:15:03.412Z","payload":{"op":"upsert_part","part":{ "...": "see § 5" }}}

```

Rules:

- `id:` is `<runId>:<seq>` ([README](./README.md#streaming)). `event:` is the event type. `data:` is **one line of JSON**: the full envelope. The envelope repeats `id` and `type`, so a client that ignores the SSE field names still has everything.
- `data:` is always a single line. JSON escapes newlines, so no event ever needs a multi-line `data:`.
- Text is UTF-8. Arabic is sent as is, not as `\u` escapes (smaller, and easy to read in logs).
- The first bytes on the wire are a `retry: 3000` line and a comment line `: stream-open`. The comment forces headers and the first chunk out through every proxy. `retry:` is a hint for SSE libraries. The Hawaleak client does its own backoff ([§ 11](#11-reconnection-and-resume)) and treats `retry:` as a lower bound.
- A comment line (starting with `:`) is never used for data. Heartbeats are real events (below), not comments, so a client that doesn't surface comments (React Native stream readers usually don't) still sees them.
- After the terminal event the server closes the stream. The client treats a close without a terminal event as an interrupted request ([§ 11](#11-reconnection-and-resume)).

### Heartbeat [PROPOSED]

The [README](./README.md#streaming) fixes one `heartbeat` event every 15 s. Decisions this document adds:

- It is emitted by the SSE reader (the `tail()` in [fastapi-service-specification.md § 6.3](./fastapi-service-specification.md)) when `XREAD BLOCK` times out with nothing new for 15 s. It is **not stored in Redis** and **does not take a `seq`**.
- It has `seq: 0` in the envelope (`id` field `<runId>:0`) and **no SSE `id:` line**, so it never moves the client's cursor (`Last-Event-ID`). This matches the FastAPI specification's assumption.
- NestJS passes it through unchanged. NestJS does not invent heartbeats. If FastAPI goes silent for 45 s (three missed heartbeats), NestJS closes the upstream request and ends the client stream, and the client then resumes ([§ 11](#11-reconnection-and-resume)). The same rule is in [nestjs-api-specification.md § 6.5](./nestjs-api-specification.md).

"Seq is gapless" in this document means: **real events** have `seq` 1, 2, 3 … with no hole. Heartbeats are outside that count.

## 3. TypeScript contract [PROPOSED]

Source of truth is the Pydantic models in `services/ai/app/contracts/`
([§ 4](#4-pydantic-contract-proposed)). This TypeScript is the mirror that lives in
`packages/types/src/ai/`. A CI contract test compares the exported JSON
Schemas ([testing-and-evaluation.md](./testing-and-evaluation.md)).

```ts
// packages/types/src/ai/events.ts

export type AiEventType =
  | 'run.started'
  | 'agent.thinking'
  | 'tool.started'
  | 'tool.completed'
  | 'message.delta'
  | 'workspace.updated'
  | 'approval.required'
  | 'run.completed'
  | 'run.failed'
  | 'heartbeat';

/** The README envelope. */
export interface AiEvent<TType extends AiEventType, TPayload> {
  id: `${string}:${number}`; // `<runId>:<seq>`
  type: TType;
  runId: string;
  conversationId: string;
  seq: number; // real events: 1, 2, 3 ... gapless. heartbeat: 0
  at: string; // ISO-8601 UTC
  payload: TPayload;
}

export type AgentPhase =
  | 'understanding'
  | 'retrieving_context'
  | 'planning'
  | 'executing_tools'
  | 'evaluating'
  | 'responding';

/** Tool names from the README internal routes table. `catalog.search` is [FUTURE]. */
export type AiToolName =
  | 'places.search'
  | 'places.nearby'
  | 'places.details'
  | 'categories.list'
  | 'areas.resolve'
  | 'catalog.search';

export type ToolFailureKind =
  | 'timeout'
  | 'upstream_error'
  | 'invalid_input'
  | 'rate_limited'
  | 'unavailable'
  | 'cancelled';

// ---- payloads -------------------------------------------------------------

export interface RunStartedPayload {
  userMessageId: string;
  assistantMessageId: string;
  state: 'running';
  startedAt: string;
  deadlineAt: string; // startedAt + AI_RUN_DEADLINE_S
  locale: 'ar' | 'en';
}

export interface AgentThinkingPayload {
  phase: AgentPhase;
  statusKey: string; // `ai.status.*`, never free text
  iteration: number; // planning iteration, 0 before the first
}

export interface ToolStartedPayload {
  toolExecutionId: string;
  tool: AiToolName;
  statusKey: string; // `ai.status.searching` or a tool-specific key
  iteration: number;
}

export interface ToolCompletedPayload {
  toolExecutionId: string;
  tool: AiToolName;
  ok: boolean;
  durationMs: number;
  resultCount: number | null; // number of items returned, null if not a list
  failureKind: ToolFailureKind | null; // null when ok
}

export interface MessageDeltaPayload {
  messageId: string; // the assistant message
  partId: string; // the streaming `text` part
  ordinal: number; // 0, 1, 2 ... per partId, gapless
  textDelta: string; // plain text, never markdown or HTML
}

export type WorkspaceLayoutMode =
  | 'conversation'
  | 'results'
  | 'map'
  | 'comparison'
  | 'detail';

export type WorkspaceUpdatedPayload =
  | { op: 'upsert_part'; part: UserPart }
  | { op: 'remove_part'; partId: string }
  | { op: 'set_layout'; layout: WorkspaceLayoutMode };

export type ApprovalActionType = string; // [FUTURE] no v1 tool needs approval

export interface ApprovalRequiredPayload {
  approvalId: string;
  actionType: ApprovalActionType;
  summaryKey: string; // i18n key, with `summaryParams` below
  summaryParams: Record<string, string | number>;
  expiresAt: string;
}

export type RunFailReason =
  | 'cancelled'
  | 'deadline_exceeded'
  | 'tool_limit'
  | 'iteration_limit'
  | 'token_budget'
  | 'cost_budget'
  | 'provider_unavailable'
  | 'provider_error'
  | 'tools_unavailable'
  | 'tool_auth' // NestJS refused the tool token (secret mismatch); alerts
  | 'persistence' // a database write failed
  | 'internal_error'
  | 'interrupted' // state interrupted, cause unknown
  | 'service_restart' // state interrupted, found by the startup sweep
  | 'service_shutdown'; // state interrupted, lost in a graceful shutdown

export interface RunCompletedPayload {
  state: 'completed';
  assistantMessageId: string;
  outcome: 'answered' | 'partial_results' | 'no_results' | 'clarification' | 'conversational';
  toolCalls: number;
  durationMs: number;
  completedAt: string;
}

export interface RunFailedPayload {
  state: 'failed' | 'cancelled' | 'interrupted';
  reason: RunFailReason;
  errorKey: string; // `ai.error.*`
  retryable: boolean; // true: sending the same text again may work
  hasPartialParts: boolean; // true: parts already shown stay valid
  failedAt: string;
}

export type HeartbeatPayload = Record<string, never>;

// ---- the discriminated union ---------------------------------------------

export type RunStartedEvent = AiEvent<'run.started', RunStartedPayload>;
export type AgentThinkingEvent = AiEvent<'agent.thinking', AgentThinkingPayload>;
export type ToolStartedEvent = AiEvent<'tool.started', ToolStartedPayload>;
export type ToolCompletedEvent = AiEvent<'tool.completed', ToolCompletedPayload>;
export type MessageDeltaEvent = AiEvent<'message.delta', MessageDeltaPayload>;
export type WorkspaceUpdatedEvent = AiEvent<'workspace.updated', WorkspaceUpdatedPayload>;
export type ApprovalRequiredEvent = AiEvent<'approval.required', ApprovalRequiredPayload>;
export type RunCompletedEvent = AiEvent<'run.completed', RunCompletedPayload>;
export type RunFailedEvent = AiEvent<'run.failed', RunFailedPayload>;
export type HeartbeatEvent = AiEvent<'heartbeat', HeartbeatPayload>;

export type AiStreamEvent =
  | RunStartedEvent
  | AgentThinkingEvent
  | ToolStartedEvent
  | ToolCompletedEvent
  | MessageDeltaEvent
  | WorkspaceUpdatedEvent
  | ApprovalRequiredEvent
  | RunCompletedEvent
  | RunFailedEvent
  | HeartbeatEvent;

export type TerminalEvent = RunCompletedEvent | RunFailedEvent;

export const isTerminal = (e: AiStreamEvent): e is TerminalEvent =>
  e.type === 'run.completed' || e.type === 'run.failed';
```

`UserPart` and its payloads are defined once, in [§ 5](#5-user-visible-parts-proposed).

### Decision: how cancelled and interrupted runs end [PROPOSED]

The README has run states `completed`, `failed`, `cancelled`, `interrupted`
and one event for each of `run.completed` and `run.failed`. This document
fixes the mapping:

| Run state | Terminal event | Fields |
| :--- | :--- | :--- |
| `completed` | `run.completed` | `state: 'completed'` |
| `failed` | `run.failed` | `state: 'failed'`, `reason` from the table in [§ 6.9](#69-runfailed) |
| `cancelled` | `run.failed` | `state: 'cancelled'`, `reason: 'cancelled'` |
| `interrupted` | `run.failed` | `state: 'interrupted'`, `reason: 'interrupted'` |

So there are exactly **two terminal event types**, and the `state` field says
which run state the run reached. A client never derives the state from the
event name alone. A cancelled run is not an error: the client shows it as a
quiet "stopped" state, not an error banner ([expo-workspace-integration.md](./expo-workspace-integration.md)).

## 4. Pydantic contract [PROPOSED]

Pydantic v2, in `services/ai/app/contracts/events.py`. Field names are
camelCase on the wire through an alias generator. `extra='forbid'` on output
models keeps the server honest. Input models on the client side use
`extra='ignore'` (Postgres parts replay through the same models).

```python
from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class WireModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
        frozen=True,
    )


AgentPhase = Literal[
    "understanding", "retrieving_context", "planning",
    "executing_tools", "evaluating", "responding",
]
AiToolName = Literal[
    "places.search", "places.nearby", "places.details",
    "categories.list", "areas.resolve", "catalog.search",
]
ToolFailureKind = Literal[
    "timeout", "upstream_error", "invalid_input",
    "rate_limited", "unavailable", "cancelled",
]
RunFailReason = Literal[
    "cancelled", "deadline_exceeded", "tool_limit", "iteration_limit",
    "token_budget", "cost_budget", "provider_unavailable", "provider_error",
    "tools_unavailable", "tool_auth", "persistence", "internal_error",
    "interrupted", "service_restart", "service_shutdown",
]
WorkspaceLayoutMode = Literal["conversation", "results", "map", "comparison", "detail"]


class EventBase(WireModel):
    id: str            # "<runId>:<seq>"
    run_id: str
    conversation_id: str
    seq: int = Field(ge=0)   # 0 only for a heartbeat
    at: datetime


# ---- payloads ---------------------------------------------------------------
class RunStartedPayload(WireModel):
    user_message_id: str
    assistant_message_id: str
    state: Literal["running"]
    started_at: datetime
    deadline_at: datetime
    locale: Literal["ar", "en"]


class AgentThinkingPayload(WireModel):
    phase: AgentPhase
    status_key: str = Field(pattern=r"^ai\.status\.[A-Za-z]+$")
    iteration: int = Field(ge=0)


class ToolStartedPayload(WireModel):
    tool_execution_id: str
    tool: AiToolName
    status_key: str = Field(pattern=r"^ai\.status\.[A-Za-z]+$")
    iteration: int = Field(ge=0)


class ToolCompletedPayload(WireModel):
    tool_execution_id: str
    tool: AiToolName
    ok: bool
    duration_ms: int = Field(ge=0)
    result_count: int | None = Field(default=None, ge=0)
    failure_kind: ToolFailureKind | None = None


class MessageDeltaPayload(WireModel):
    message_id: str
    part_id: str
    ordinal: int = Field(ge=0)
    text_delta: str = Field(min_length=1, max_length=2000)


class UpsertPartOp(WireModel):
    op: Literal["upsert_part"]
    part: "UserPart"


class RemovePartOp(WireModel):
    op: Literal["remove_part"]
    part_id: str


class SetLayoutOp(WireModel):
    op: Literal["set_layout"]
    layout: WorkspaceLayoutMode


WorkspaceUpdatedPayload = Annotated[
    Union[UpsertPartOp, RemovePartOp, SetLayoutOp], Field(discriminator="op")
]


class ApprovalRequiredPayload(WireModel):
    approval_id: str
    action_type: str
    summary_key: str
    summary_params: dict[str, str | int | float]
    expires_at: datetime


class RunCompletedPayload(WireModel):
    state: Literal["completed"]
    assistant_message_id: str
    outcome: Literal["answered", "partial_results", "no_results", "clarification", "conversational"]
    tool_calls: int = Field(ge=0)
    duration_ms: int = Field(ge=0)
    completed_at: datetime


class RunFailedPayload(WireModel):
    state: Literal["failed", "cancelled", "interrupted"]
    reason: RunFailReason
    error_key: str = Field(pattern=r"^ai\.error\.[A-Za-z]+$")
    retryable: bool
    has_partial_parts: bool
    failed_at: datetime


class HeartbeatPayload(WireModel):
    pass


# ---- events (discriminated on `type`) ---------------------------------------
class RunStartedEvent(EventBase):
    type: Literal["run.started"]
    payload: RunStartedPayload


class AgentThinkingEvent(EventBase):
    type: Literal["agent.thinking"]
    payload: AgentThinkingPayload


class ToolStartedEvent(EventBase):
    type: Literal["tool.started"]
    payload: ToolStartedPayload


class ToolCompletedEvent(EventBase):
    type: Literal["tool.completed"]
    payload: ToolCompletedPayload


class MessageDeltaEvent(EventBase):
    type: Literal["message.delta"]
    payload: MessageDeltaPayload


class WorkspaceUpdatedEvent(EventBase):
    type: Literal["workspace.updated"]
    payload: WorkspaceUpdatedPayload


class ApprovalRequiredEvent(EventBase):
    type: Literal["approval.required"]
    payload: ApprovalRequiredPayload


class RunCompletedEvent(EventBase):
    type: Literal["run.completed"]
    payload: RunCompletedPayload


class RunFailedEvent(EventBase):
    type: Literal["run.failed"]
    payload: RunFailedPayload


class HeartbeatEvent(EventBase):
    type: Literal["heartbeat"]
    payload: HeartbeatPayload


AiStreamEvent = Annotated[
    Union[
        RunStartedEvent, AgentThinkingEvent, ToolStartedEvent, ToolCompletedEvent,
        MessageDeltaEvent, WorkspaceUpdatedEvent, ApprovalRequiredEvent,
        RunCompletedEvent, RunFailedEvent, HeartbeatEvent,
    ],
    Field(discriminator="type"),
]
```

`UserPart` (the Pydantic union of part models) is in
[§ 5.3](#53-pydantic-part-models).

## 5. User-visible parts [PROPOSED]

This is the **single place** where part payload schemas are defined. The
Expo document and the database document link here.

Part types come from the [README](./README.md#data-the-ai-schema). The twelve
`part_type` values split into:

| Group | Types | Sent to the app |
| :--- | :--- | :--- |
| User-visible (`visibility = 'user'`) | `text`, `status`, `place_cards`, `product_cards` [FUTURE], `map`, `comparison`, `action_proposal`, `clarification`, `notice`, `error` | yes, in `workspace.updated` and in history |
| Internal (`visibility = 'internal'`) | `tool_call`, `tool_result` | **never** |

### 5.1 The part envelope and versioning

```ts
// packages/types/src/ai/parts.ts

export type UserPartType =
  | 'text' | 'status' | 'place_cards' | 'product_cards' | 'map'
  | 'comparison' | 'action_proposal' | 'clarification' | 'notice' | 'error';

interface PartBase<TType extends UserPartType, TPayload> {
  partId: string;          // uuidv7, stable for the life of the part
  messageId: string;       // the assistant message this part belongs to
  ordinal: number;         // display order inside the message, from 0
  type: TType;
  schemaVersion: 1;        // literal per type; a new version is a new member of the union
  payload: TPayload;
  createdAt: string;
}

export type UserPart =
  | PartBase<'text', TextPayload>
  | PartBase<'status', StatusPayload>
  | PartBase<'place_cards', PlaceCardsPayload>
  | PartBase<'product_cards', ProductCardsPayload>   // [FUTURE]
  | PartBase<'map', MapPayload>
  | PartBase<'comparison', ComparisonPayload>
  | PartBase<'action_proposal', ActionProposalPayload>
  | PartBase<'clarification', ClarificationPayload>
  | PartBase<'notice', NoticePayload>
  | PartBase<'error', ErrorPayload>;

/**
 * What a client really receives: a part it knows, or one it doesn't.
 * Decode with `decodePart(raw: unknown): UserPart | UnknownPart`.
 */
export interface UnknownPart {
  partId: string;
  messageId: string;
  ordinal: number;
  type: string;
  schemaVersion: number;
  payload: unknown;
  createdAt: string;
}
```

**Versioning rules**

1. Every part has `schemaVersion` (a `smallint` column in `ai.message_parts`, a field on the wire). v1 of every type is `1`.
2. **Additive change** (a new optional field, a new enum member the client can ignore) keeps the version. Clients ignore unknown fields.
3. **Breaking change** (a field removed, renamed or retyped, a required field added, a meaning changed) makes a new version. The server writes **only the newest version**. It never rewrites stored parts and never converts old parts to new ones.
4. The service keeps a Pydantic model for **every version ever stored**, so it can validate and read old rows. Removing a version model needs a data migration first.
5. A client keeps a renderer for every version it shipped with ([expo-workspace-integration.md](./expo-workspace-integration.md): registry keyed by type and version). Old versions stay renderable because the stored payload and the old renderer both still exist.
6. **Client fallback.** A type or version the client doesn't know decodes to `UnknownPart`. It renders as a `notice` row with key `ai.part.unsupported` ("update the app to see this"), never crashes, never hides the rest of the message. If the same message has a `text` part, that part still shows.
7. New part **types** are additive: old clients show the fallback. A new type that carries the main answer must therefore always travel with a `text` part that says the same thing in words. Exception (2026-12-17): a `clarification` is the one question of its message, so it travels alone, never with a second `text` part that also asks; its `payload.text` holds the same question in words for a client that lacks the key.
8. Untrusted text. Any string that came from a place, a business or a model (names, offerings, the model's `text`) is **plain text**. The app renders it as text only: no markdown, no HTML, no links that open on their own ([security-and-permissions.md](./security-and-permissions.md)).

### 5.2 Payload schemas

```ts
// ---- text -----------------------------------------------------------------
export interface TextPayload {
  text: string;   // plain text, max 4000 characters
  /** Conversational answers only (`outcome = 'conversational'`): up to 3 example prompts
   *  (each 1..120 chars) the app shows as chips; a tap sends that text as a new message.
   *  Absent, never null, on every other text part. */
  suggestions?: string[];
}

// ---- status: a lasting note, e.g. "searched wider" -------------------------
// Transient progress uses `agent.thinking`, not this part.
export interface StatusPayload {
  statusKey: string;                              // `ai.status.*`
  params?: Record<string, string | number>;       // e.g. { radiusKm: 3 }
}

// ---- place_cards ----------------------------------------------------------
export type MatchReason = 'name' | 'category' | 'offering' | 'district';
// `MatchReason` equals the API's `SearchMatch` (apps/api places/search.ts).

export type AvailabilityState =
  | 'verified' | 'business_reported' | 'unknown' | 'outdated';

export type Confidence = 'high' | 'medium' | 'low';

export interface PlaceCardItem {
  placeId: string;
  name: string;
  nameAr: string | null;
  categorySlug: string;               // a slug returned by categories.list
  lat: number;                        // the place's public pin (not the user's)
  lng: number;
  distanceKm: number | null;          // km, 1 decimal, from NestJS only
  distanceKind: 'straight_line';      // always, ADR-050. Shown as "about X km"
  openNow: boolean | null;            // null when the place has no hours
  closesAt: string | null;            // ISO-8601, from the tool result
  opensAt: string | null;
  phone?: string;
  whatsapp?: string;
  matchReason: MatchReason;
  matchedOffering?: string;           // plain text from the place's offerings
  availability: AvailabilityState;    // today always 'unknown'
  availabilityCheckedAt: string | null; // null while 'unknown'
  confidence: Confidence;             // see location-and-search.md
}

export interface PlaceCardsPayload {
  items: PlaceCardItem[];             // 1..10, already in final display order
  headingKey?: string;                // e.g. ai.results.heading.nearby
  searchedRadiusKm: number | null;    // the widest radius that produced them
}

// ---- product_cards [FUTURE: BL4c catalog, ADR-059] ---------------------------
export interface ProductCardItem {
  productId: string;
  placeId: string;
  name: string;
  nameAr: string | null;
  priceMinor: number | null;          // integer piasters (ADR-059)
  currency: 'EGP';
  availability: AvailabilityState;
  availabilityCheckedAt: string | null;
  confidence: Confidence;
}
export interface ProductCardsPayload {
  items: ProductCardItem[];
}

// ---- map ------------------------------------------------------------------
export interface MapPin {
  placeId: string;                    // must appear in a place_cards part
  lat: number;
  lng: number;
  rank: number;                       // 1 = best
}
export interface MapBounds {
  south: number; west: number; north: number; east: number;
}
export interface MapPayload {
  pins: MapPin[];                     // 1..10
  bounds: MapBounds | null;           // null: the client fits the pins
  showUserLocation: boolean;          // the client draws its own dot
}
// No tiles, no geocoding, no external provider data (ADR-055).

// ---- comparison -----------------------------------------------------------
export type ComparisonValue = string | number | boolean | null;
export interface ComparisonRow {
  key: string;                                    // e.g. 'distanceKm', 'openNow'
  labelKey?: string;                              // `ai.comparison.attr.*`
  label?: { ar: string; en: string };             // from a category attribute definition
  values: Record<string, ComparisonValue>;        // placeId -> value, from tool results only
}
export interface ComparisonPayload {
  placeIds: string[];                 // 2..4, all present in a place_cards part
  rows: ComparisonRow[];
}

// ---- action_proposal ------------------------------------------------------
export type ClientAction =
  | 'open_place' | 'directions' | 'call' | 'whatsapp' | 'save_place';
export interface ActionProposalItem {
  action: ClientAction;
  placeId: string;
  labelKey: string;                   // `ai.action.*`
}
export interface ActionProposalPayload {
  items: ActionProposalItem[];        // 1..5
}
// A proposal is only a hint. The user's tap runs the action in the app.

// ---- clarification ----------------------------------------------------------
export interface ClarificationOption {
  id: string;
  labelKey?: string;
  label?: string;                     // plain text when there is no key
}
export interface ClarificationPayload {
  askFor: 'location' | 'item' | 'other';
  questionKey?: string;               // `ai.clarify.*`
  text?: string;                      // the question, when no key fits
  options: ClarificationOption[];     // 0..4
  allowFreeText: boolean;
}

// ---- notice -----------------------------------------------------------------
export type NoticeKey =
  | 'medicineUnknown'
  | 'availabilityUnknown'
  | 'partialResults'
  | 'radiusWidened'     // params: { radiusKm }
  | 'hoursUnknown'
  | 'nothingFound'
  | 'resultsOutsideArea'
  | 'categoryNotAvailable'
  | 'locationApproximate';
// The keys of agent-runtime.md (`ai.notice.partialResults`, `radiusWidened`,
// `medicineUnknown`) plus the ones this spec adds. i18n key: `ai.notice.<noticeKey>`.
export interface NoticePayload {
  noticeKey: NoticeKey;               // i18n `ai.notice.<noticeKey>`
  level: 'info' | 'warning';
  params?: Record<string, string | number>;
}

// ---- error ----------------------------------------------------------------
export interface ErrorPayload {
  errorKey: string;                   // `ai.error.*`
  retryable: boolean;
}
```

Field rules that matter:

- `PlaceCardItem` fields come only from tool results. The agent cannot add a place or change a distance, an open status or a phone number. A grounding check in FastAPI rejects a card whose `placeId` was not in a tool result of this run ([security-and-permissions.md](./security-and-permissions.md), [tool-contracts.md](./tool-contracts.md)).
- `availability` is never worded as confirmed unless it is `verified` or `business_reported`; both are impossible today ([location-and-search.md](./location-and-search.md#10-availability)).
- `medicineUnknown` must be present in the message whenever the request is for a medicine (README, ADR-074 answer 4).
- A `map` pin and a `comparison` column must refer to a `placeId` that appears in a `place_cards` part of the same message. The reducer drops a pin that has no card.

### 5.3 Pydantic part models

```python
class PartBase(WireModel):
    part_id: str
    message_id: str
    ordinal: int = Field(ge=0)
    schema_version: Literal[1]
    created_at: datetime


MatchReason = Literal["name", "category", "offering", "district"]
AvailabilityState = Literal["verified", "business_reported", "unknown", "outdated"]
Confidence = Literal["high", "medium", "low"]
ClientAction = Literal["open_place", "directions", "call", "whatsapp", "save_place"]
NoticeKey = Literal[
    "medicineUnknown", "availabilityUnknown", "partialResults", "radiusWidened",
    "hoursUnknown", "nothingFound", "resultsOutsideArea",
    "categoryNotAvailable", "locationApproximate",
]


class TextPayload(WireModel):
    text: str = Field(min_length=1, max_length=4000)
    suggestions: list[str] | None = Field(default=None, max_length=3)  # omitted when None


class StatusPayload(WireModel):
    status_key: str = Field(pattern=r"^ai\.status\.[A-Za-z]+$")
    params: dict[str, str | int | float] | None = None


class PlaceCardItem(WireModel):
    place_id: str
    name: str
    name_ar: str | None
    category_slug: str = Field(pattern=r"^[a-z][a-z0-9-]{1,39}$")
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    distance_km: float | None = Field(ge=0)
    distance_kind: Literal["straight_line"]
    open_now: bool | None
    closes_at: datetime | None
    opens_at: datetime | None
    phone: str | None = None
    whatsapp: str | None = None
    match_reason: MatchReason
    matched_offering: str | None = Field(default=None, max_length=200)
    availability: AvailabilityState
    availability_checked_at: datetime | None
    confidence: Confidence


class PlaceCardsPayload(WireModel):
    items: list[PlaceCardItem] = Field(min_length=1, max_length=10)
    heading_key: str | None = None
    searched_radius_km: float | None = None


class MapPin(WireModel):
    place_id: str
    lat: float
    lng: float
    rank: int = Field(ge=1)


class MapBounds(WireModel):
    south: float
    west: float
    north: float
    east: float


class MapPayload(WireModel):
    pins: list[MapPin] = Field(min_length=1, max_length=10)
    bounds: MapBounds | None
    show_user_location: bool


class ComparisonRow(WireModel):
    key: str
    label_key: str | None = None
    label: dict[Literal["ar", "en"], str] | None = None
    values: dict[str, str | int | float | bool | None]


class ComparisonPayload(WireModel):
    place_ids: list[str] = Field(min_length=2, max_length=4)
    rows: list[ComparisonRow]


class ActionProposalItem(WireModel):
    action: ClientAction
    place_id: str
    label_key: str


class ActionProposalPayload(WireModel):
    items: list[ActionProposalItem] = Field(min_length=1, max_length=5)


class ClarificationOption(WireModel):
    id: str
    label_key: str | None = None
    label: str | None = None


class ClarificationPayload(WireModel):
    ask_for: Literal["location", "item", "other"]
    question_key: str | None = None
    text: str | None = Field(default=None, max_length=300)
    options: list[ClarificationOption] = Field(max_length=4)
    allow_free_text: bool


class NoticePayload(WireModel):
    notice_key: NoticeKey
    level: Literal["info", "warning"]
    params: dict[str, str | int | float] | None = None


class ErrorPayload(WireModel):
    error_key: str = Field(pattern=r"^ai\.error\.[A-Za-z]+$")
    retryable: bool


class TextPart(PartBase):
    type: Literal["text"]
    payload: TextPayload

class StatusPart(PartBase):
    type: Literal["status"]
    payload: StatusPayload

class PlaceCardsPart(PartBase):
    type: Literal["place_cards"]
    payload: PlaceCardsPayload

class MapPart(PartBase):
    type: Literal["map"]
    payload: MapPayload

class ComparisonPart(PartBase):
    type: Literal["comparison"]
    payload: ComparisonPayload

class ActionProposalPart(PartBase):
    type: Literal["action_proposal"]
    payload: ActionProposalPayload

class ClarificationPart(PartBase):
    type: Literal["clarification"]
    payload: ClarificationPayload

class NoticePart(PartBase):
    type: Literal["notice"]
    payload: NoticePayload

class ErrorPart(PartBase):
    type: Literal["error"]
    payload: ErrorPayload

# product_cards is [FUTURE]: added with the catalog (ADR-059) as ProductCardsPart.

UserPart = Annotated[
    Union[
        TextPart, StatusPart, PlaceCardsPart, MapPart, ComparisonPart,
        ActionProposalPart, ClarificationPart, NoticePart, ErrorPart,
    ],
    Field(discriminator="type"),
]
```

When a new `schema_version` appears, the Python side becomes a union
discriminated on the pair (`type`, `schema_version`), for example through a
`Field(discriminator="kind")` computed field, or one `TypeAdapter` per
version. The choice is left to the implementation; the rule is that every
stored version stays parseable.

## 6. Events one by one

Common to all: envelope from [§ 3](#3-typescript-contract-proposed); `seq`
gapless; `at` is server time in UTC.

### 6.1 `run.started`

| | |
| :--- | :--- |
| Payload | `RunStartedPayload` |
| Required | all fields |
| Optional | none |
| Ordering | **Always `seq` 1.** Exactly one per run. Nothing is sent before it except `retry:` and the stream-open comment |
| Persistence | `ai.agent_runs`: state `running`, start time, deadline. The user message and the empty assistant message already exist (written when the run was accepted, state `queued`) |
| Client | Create the run in the store, start the deadline countdown, show the status line, switch the composer to a Stop button |

### 6.2 `agent.thinking`

| | |
| :--- | :--- |
| Payload | `AgentThinkingPayload`: `phase`, `statusKey`, `iteration` |
| Required | all |
| Optional | none |
| Ordering | After `run.started`. Zero or more. Phases follow the README table. The phase may go back from `evaluating` to `planning` when the agent replans |
| Persistence | **Not persisted.** Transient. Only the last status of a run is useful, and it is useless after the run ends |
| Client | Replace the single status line with `t(statusKey)`. Never append. Never shows model reasoning: the key is the whole message |

### 6.3 `tool.started` and 6.4 `tool.completed`

| | |
| :--- | :--- |
| Payload | `ToolStartedPayload`, `ToolCompletedPayload` |
| Required | all fields in both |
| Optional | none (`resultCount` and `failureKind` are nullable, not omitted) |
| Ordering | A `tool.started` for a `toolExecutionId` comes before its `tool.completed`. Parallel calls (up to `AI_MAX_PARALLEL_TOOLS`) interleave, so `toolExecutionId` is the key. Every started tool gets exactly one completed, even on failure, timeout or cancellation (`failureKind: 'cancelled'`) |
| Persistence | **Not as events.** The rows live in `ai.tool_executions` (full input, output summary, timings, retries; see [database-design.md](./database-design.md)). The app never sees raw tool input or output |
| Client | Show a tool row ("Searching nearby places…") while open, mark it done or failed on completion. A failed tool does not by itself mean a failed run: the agent may retry or try another strategy |

Exposure rule: these events carry the tool **name**, a status key and counts.
They never carry the query text, coordinates or result bodies.

### 6.5 `message.delta`

| | |
| :--- | :--- |
| Payload | `MessageDeltaPayload`: `messageId`, `partId`, `ordinal`, `textDelta` |
| Required | all |
| Optional | none |
| Ordering | Belongs to one `text` part. `ordinal` is 0, 1, 2 … per `partId`, with no gap. Deltas for a part come before the final `workspace.updated` `upsert_part` of that part. A run can stream several text parts one after another (for example an intro, then cards, then a closing line) |
| Persistence | **Individual deltas are never persisted.** FastAPI keeps the running text in memory. The complete text is written to `ai.message_parts` as one `text` part, then sent as an authoritative `upsert_part` ([§ 7](#7-persistence-map)) |
| Client | Append `textDelta` to the buffer for `partId` if `ordinal` is the expected next one. Show the buffer as a live bubble. When the authoritative `upsert_part` arrives, replace the buffer with it. A client that missed deltas (a resume after the buffer expired) loses nothing: the final part has the whole text |

FastAPI coalesces model tokens into deltas (proposed: flush every 50 ms or 40
characters, whichever comes first; **[OPEN]** tune after Phase 4 measurements).
That bounds events per run and Redis writes.

### 6.6 `workspace.updated`

| | |
| :--- | :--- |
| Payload | `WorkspaceUpdatedPayload`, discriminated on `op` |
| Required | `op`; for `upsert_part` a `part`; for `remove_part` a `partId`; for `set_layout` a `layout` |
| Optional | none beyond that |
| Ordering | **Idempotent by `partId`:** applying the same `upsert_part` twice gives the same state. A later upsert of a `partId` replaces the earlier one entirely (no merge). A `remove_part` for an unknown id is ignored. `ordinal` decides display order, not arrival order. A `map` or `comparison` part that refers to places is sent **after** the `place_cards` part it refers to |
| Persistence | Every `upsert_part` is **written to `ai.message_parts` before the event is published** (write, commit, then XADD). `remove_part` deletes the row. `set_layout` is **not persisted**: the layout is derived again from the parts on load ([§ 12](#12-workspace-reconstruction)) |
| Client | Run the reducer: put the part into the message, keep its order, update the layout |

`remove_part` is used rarely: for example a `status` part replaced by a better
one, or a card set the agent withdrew after a grounding failure. Used
sparingly, because it makes history differ from what the user saw.

`set_layout` is a **hint** from the server (for example `results`). The client
derives its own layout from the parts and uses the hint only as a tie-breaker
([expo-workspace-integration.md](./expo-workspace-integration.md#10-workspace-layout-modes-proposed)).

### 6.7 `approval.required` [FUTURE]

| | |
| :--- | :--- |
| Payload | `ApprovalRequiredPayload`: `approvalId`, `actionType`, `summaryKey`, `summaryParams`, `expiresAt` |
| Required | all |
| Optional | none |
| Ordering | Moves the run to `awaiting_approval`. The run does not end. After the user's decision the run goes back to `running` and the stream continues |
| Persistence | `ai.action_approvals` row (see [database-design.md](./database-design.md)). The run state is updated |
| Client | v1 never receives it, because no v1 tool needs approval. A v1 client that receives it shows the `notice` fallback and does nothing else. The approval screen contract is in [expo-workspace-integration.md](./expo-workspace-integration.md) |

### 6.8 `run.completed`

| | |
| :--- | :--- |
| Payload | `RunCompletedPayload` |
| Required | all |
| Optional | none |
| Ordering | **Terminal.** Last event of the stream. Exactly one terminal event per run (`run.completed` or `run.failed`, never both). All parts are already persisted and published before it. After it the server closes the stream |
| Persistence | `ai.agent_runs`: state `completed`, end time, token usage and cost (the app never receives cost). The assistant message is marked complete |
| Client | Stop the status line, finalise the text buffers, turn the Stop button into the composer, refresh `['ai','conversations']` (new title and activity time). `outcome` is for analytics and for choosing an empty-state, not for the wording |

### 6.9 `run.failed`

| | |
| :--- | :--- |
| Payload | `RunFailedPayload` |
| Required | all |
| Optional | none |
| Ordering | **Terminal**, same rules as `run.completed`. Sent for `failed`, `cancelled` and `interrupted` runs |
| Persistence | `ai.agent_runs`: state, reason, end time. Parts already persisted stay. For `failed` and `interrupted`, if the message has no `text` part, FastAPI persists an `error` part (`errorKey`) so history shows why. For `cancelled` it persists no error part |
| Client | Show the failure by `state`: `cancelled` is a quiet "stopped" row, `failed` and `interrupted` get the error state with a retry button when `retryable`. Partial parts stay on screen when `hasPartialParts` |

`reason` values and their error keys:

| `reason` | `state` | `retryable` | `errorKey` |
| :--- | :--- | :--- | :--- |
| `cancelled` | `cancelled` | no | `ai.error.cancelled` |
| `deadline_exceeded` | `failed` | yes | `ai.error.tooSlow` |
| `tool_limit`, `iteration_limit` | `failed` | yes | `ai.error.tooComplex` |
| `token_budget`, `cost_budget` | `failed` | no | `ai.error.limitReached` |
| `provider_unavailable`, `provider_error` | `failed` | yes | `ai.error.providerDown` |
| `tools_unavailable` | `failed` | yes | `ai.error.searchDown` |
| `internal_error` | `failed` | yes | `ai.error.generic` |
| `interrupted` | `interrupted` | yes | `ai.error.interrupted` |

When a limit is hit **with results already shown**, the agent should end with
`run.completed` and `outcome: 'partial_results'` plus a `partialResults`
notice, not `run.failed` ([agent-runtime.md](./agent-runtime.md)). `run.failed`
for a limit is only for "nothing to show".

### 6.10 `heartbeat`

Covered in [§ 2](#heartbeat-proposed). Payload `{}`. Not persisted, no `seq`.
The client uses it to reset its idle timer ([§ 11](#11-reconnection-and-resume)).

## 7. Persistence map

| What | Where it ends up | Kept |
| :--- | :--- | :--- |
| `run.started`, `run.completed`, `run.failed` | State and timestamps in `ai.agent_runs` | until the conversation is deleted |
| `agent.thinking` | nowhere (Redis buffer only) | 15 min after the run ends |
| `tool.started`, `tool.completed` | the facts go to `ai.tool_executions`; the events are in the Redis buffer only | rows: until deleted; events: 15 min |
| `message.delta` | Redis buffer only. The full text becomes one `text` part | 15 min (the part: until deleted) |
| `workspace.updated` `upsert_part` | `ai.message_parts` (committed first) and the Redis buffer | part: until deleted |
| `workspace.updated` `remove_part` | deletes the `ai.message_parts` row | n/a |
| `workspace.updated` `set_layout` | Redis buffer only | 15 min |
| `approval.required` | `ai.action_approvals` [FUTURE] | until deleted |
| `heartbeat` | nowhere | n/a |

The Redis buffer is `ai:run:<runId>:events`, kept 15 minutes after the run
ends (`AI_EVENT_TTL_S=900`, README). Postgres is the long-term record.
Redis is a replay aid, and may lose data without losing a conversation.

**Write order for a part:** (1) validate the Pydantic part model, (2) run the
grounding check, (3) insert or update the `ai.message_parts` row, commit,
(4) `XADD` the `workspace.updated` event. A crash between 3 and 4 leaves a
part in history with no event. History is right, the stream is short. The run
is found `interrupted` by the startup sweep.

**Redis entry ids** ([PROPOSED]): `XADD ai:run:<runId>:events <seq>-0 …`. The
stream entry id is built from `seq`, so "after seq N" is an exact
`XRANGE (N-0 +` and "is the cursor still in the buffer" is a comparison with
the first entry. The runtime assigns `seq` from a counter it owns for the run.

## 8. Ordering guarantees (summary)

1. `run.started` is `seq` 1. Nothing real comes before it.
2. `seq` is gapless and increasing for real events. Heartbeats don't take one.
3. Exactly one terminal event, `run.completed` or `run.failed`, and it is the last real event. The server closes the stream after it.
4. Every `tool.started` has one `tool.completed`, before the terminal event.
5. `message.delta` ordinals are gapless per `partId`. The authoritative `upsert_part` of a text part comes after its deltas.
6. A part is persisted before the event that announces it.
7. A `map` or `comparison` follows the `place_cards` it refers to.
8. Order **across** parallel tool calls is not defined. Order of **display** is `ordinal`.
9. Replay (resume) delivers the same events with the same ids, in the same order.

## 9. Proxying: Mobile → NestJS → FastAPI

NestJS relays the SSE bytes as they arrive. It **never collects the whole
response** ([ADR-070](../../decisions/ADR-070.md)).

### 9.1 NestJS relay [PROPOSED]

- Open the upstream request to `AI_SERVICE_URL` (`http://ai:4710`) with a streaming HTTP client (Node `fetch` or `undici`; the response body is a `ReadableStream`). Send the 60 s assertion ([README](./README.md#service-to-service-trust)).
- Set the response headers once, before the first byte: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, `Connection: keep-alive` (HTTP/1.1 only). Do not set `Content-Length`. Call `res.flushHeaders()`.
- Write upstream chunks to `res` as they come. **Honour backpressure:** when `res.write()` returns `false`, stop reading upstream until the `drain` event.
- Use no compression middleware on these routes. [EXISTING] `main.ts` has none. If compression is added later, exclude `text/event-stream`.
- Do not parse or rewrite events in the relay, with one exception: it does **not** forward any event whose part has `visibility = 'internal'` (FastAPI never sends them; the check is defence in depth). A cheap check on the `event:` line is enough.
- When the client disconnects (`res.on('close')`), abort the upstream request. **This does not cancel the run** ([§ 13](#13-cancellation)). FastAPI sees the closed reader and stops reading Redis for that client.
- Errors **before** the first byte are normal JSON HTTP errors (`409 AI_RUN_ACTIVE`, `404`, `429`, `503 AI_UNAVAILABLE`, …). After the first byte, an upstream failure ends the stream without a terminal event. The client then resumes ([§ 11](#11-reconnection-and-resume)). NestJS never makes up a `run.failed`.
- Upstream silent for 45 s: close upstream and end the client stream ([§ 2](#heartbeat-proposed)).
- The throttler and the active-run limits are checked before the stream opens.

**As built (2026-12-17).** `ai-stream.ts` `relayStream` does the list above except the `visibility` check. It sets the four headers and calls `flushHeaders()` before the first byte; it reads the upstream web stream with a reader and writes each chunk with `res.write`, waiting for `drain` when the socket is full; `res.on('close')` aborts the upstream fetch (never the run); a 45 s silence timer, re-armed on every chunk, aborts the upstream and ends the response with no event of its own. Errors before the stream (pre-flight JSON from FastAPI, or a 200 without `text/event-stream`) are thrown as the normal JSON error before any header is sent. `Last-Event-ID` is forwarded as a header, else `?after=`; a `Last-Event-ID` of another run or a bad format is 400 `AI_CURSOR_INVALID`. 410 `AI_CURSOR_EXPIRED` is passed through. See [nestjs-api-specification.md § 15](./nestjs-api-specification.md#15-as-built-nestjs-phase-4-2026-12-17).

### 9.2 nginx [EXISTING] (2026-12-17, in `deploy/vps/nginx/hawaleak.com.conf`; reload needed on the VPS)

`deploy/vps/nginx/hawaleak.com.conf` today has no stream-aware settings.
Add a location for the two stream routes, in front of the general `api`
proxy:

```nginx
# AI streams (SSE): never buffer, never compress, allow long reads.
location ~ ^/ai/(conversations/[^/]+/messages|runs/[^/]+/events)$ {
    proxy_pass http://127.0.0.1:4700;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_cache off;
    gzip off;
    chunked_transfer_encoding on;
    proxy_read_timeout 120s;
    proxy_send_timeout 120s;
    add_header X-Accel-Buffering no;
}
```

- `proxy_read_timeout` must be at least 60 s. 120 s is proposed: it is above the 40 s run deadline plus resume slack, and far above the 15 s heartbeat.
- `X-Accel-Buffering: no` from NestJS already turns buffering off per response. The `location` block is a second, independent guard. Keep both.
- Between NestJS and FastAPI there is no nginx (compose network, `http://ai:4710`), so nothing there can buffer.
- If a CDN or WAF is added in front of the API later, it needs the same treatment. **[OPEN]** none today.

## 10. Backpressure [PROPOSED]

```text
run task (asyncio) --XADD--> Redis stream <--XREAD BLOCK-- SSE reader --> NestJS --> client
```

- The **run never waits for a client.** It writes events into Redis at its own pace. There is no queue between the run and the socket.
- Each connected reader is a separate coroutine in FastAPI that does `XREAD BLOCK 15000 STREAMS ai:run:<id>:events <lastId>`, writes what it got to its response and loops. A slow reader falls behind in the stream, not in memory.
- If the reader is slow, TCP flow control pushes back to FastAPI's `send`, then the reader simply reads Redis later. NestJS pauses upstream reads on `drain` ([§ 9.1](#91-nestjs-relay-proposed)).
- A reader that lags more than the buffer holds loses its cursor: next resume answers `410 AI_CURSOR_EXPIRED` and the client refetches history ([§ 11](#11-reconnection-and-resume)).
- A cap on the buffer per run (proposed: `MAXLEN ~` a few thousand entries; deltas are coalesced, so a run stays well under it) stops a runaway run from filling Redis. **[OPEN]** exact cap, set when Phase 4 measures events per run.
- A slow client never slows the run and never holds a run slot longer.

## 11. Reconnection and resume

### 11.1 Cursors

The cursor is the last `id:` the client received, i.e. `<runId>:<seq>`.
`Last-Event-ID` is sent as an HTTP header. Because `GET /ai/runs/:runId/events`
also accepts `?after=<seq>`, a client that can't set headers (or one that has
only the seq) uses that.

### 11.2 Client states

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Streaming: send message
    Streaming --> Streaming: next event in order
    Streaming --> Reconnecting: connection lost or idle over 40 s
    Streaming --> Done: run.completed or run.failed
    Reconnecting --> Streaming: resume ok
    Reconnecting --> Recovering: 410 AI_CURSOR_EXPIRED
    Reconnecting --> Reconnecting: network error and attempts left
    Reconnecting --> Lost: attempts used up
    Recovering --> Done: run is terminal in history
    Recovering --> Streaming: run still active
    Lost --> Idle: show retry
    Done --> Idle
```

### 11.3 Rules

1. A stream that closes **without** a terminal event, errors, or is idle for 40 s (more than two heartbeat gaps) is "interrupted". The client resumes with `GET /ai/runs/:runId/events` and its `Last-Event-ID`.
2. Backoff: 1 s, 2 s, 4 s, then 8 s with jitter, at most 5 attempts or until the run deadline plus 30 s has passed. [OPEN: tune.] The SSE `retry:` value is a lower bound.
3. Before resuming, the client does not need to refresh its token if the access token still has more than 30 s left. Otherwise it refreshes first, with the single-flight refresher ([expo-workspace-integration.md](./expo-workspace-integration.md#5-token-refresh-before-a-stream-proposed-change)).
4. FastAPI replays from Redis every event with `seq` greater than the cursor, then keeps reading live events. If the run is already terminal, it replays up to and including the terminal event, then closes.
5. **`410 AI_CURSOR_EXPIRED`** (cursor older than the buffer, or the buffer is gone): the client calls `GET /ai/runs/:runId` and `GET /ai/conversations/:id`. History has every committed part. If the run is terminal, the client rebuilds the message from history and is done. If it is still `running`, the client shows history and re-attaches with `GET /ai/runs/:runId/events` with **no cursor**; the server then replays what it has and continues live. The reducer's idempotent upserts make the overlap harmless.
6. `404 AI_RUN_NOT_FOUND` (not yours, or deleted): drop the run, refetch the conversation.
7. A run in state `interrupted` is not continued ([README](./README.md#public-routes-nestjs-mobile-facing)). The client shows the failure and offers to send the message again with a **new** `Idempotency-Key`.
8. The run keeps going while the client is away: a user who backgrounds the app and comes back within the buffer time gets the full replay. After that, they get history.
9. Resuming a run with the **same `Idempotency-Key`** and the same body (a client that never saw the first response) attaches to the existing run and replays from the start of the buffer. A different body gives `409 AI_IDEMPOTENCY_CONFLICT`. If the buffer is gone, the answer is `410 AI_CURSOR_EXPIRED`, and the client recovers from history as in rule 5.

### 11.4 Duplicate prevention

- The client drops any event whose `seq` is not greater than `lastSeq`.
- `upsert_part` is idempotent by `partId`.
- A **message** is sent once per `Idempotency-Key`. The client makes the key when the user taps send and reuses it for any automatic retry of that same send.
- `message.delta` is deduplicated by `seq` first, and by `ordinal` second.

## 12. Workspace reconstruction

The workspace on screen is **a pure function of the events seen** (and,
after a reload, of the stored parts). There is one reducer. The same reducer
runs on live events, on replayed events and on history.

### 12.1 State and signature

```ts
// packages/types/src/ai/workspace.ts (types) and apps/mobile (reducer)

export type WorkspaceRunStatus =
  | 'idle' | 'streaming' | 'completed' | 'failed' | 'cancelled' | 'interrupted';

export interface ToolRow {
  toolExecutionId: string;
  tool: AiToolName;
  statusKey: string;
  state: 'running' | 'done' | 'failed';
  failureKind: ToolFailureKind | null;
}

export interface WorkspaceState {
  conversationId: string | null;
  runId: string | null;
  status: WorkspaceRunStatus;
  lastSeq: number;                          // highest real seq applied
  statusKey: string | null;                 // the one status line
  tools: Record<string, ToolRow>;           // by toolExecutionId
  parts: Record<string, UserPart | UnknownPart>; // by partId
  order: string[];                          // partIds sorted by (messageId order, ordinal)
  textBuffers: Record<string, { next: number; text: string }>; // by partId
  layoutHint: WorkspaceLayoutMode | null;
  layout: WorkspaceLayoutMode;              // derived, see expo document
  terminal: RunCompletedPayload | RunFailedPayload | null;
  pendingApprovalId: string | null;         // [FUTURE]
  needsResume: boolean;                     // a seq gap was seen
}

export const initialWorkspaceState: WorkspaceState;

/** Pure. Never mutates its input. Never throws on unknown or odd input. */
export function reduceWorkspace(
  state: WorkspaceState,
  event: AiStreamEvent,
): WorkspaceState;

/** History uses the same reducer: each stored part becomes an upsert event. */
export function workspaceFromHistory(
  conversationId: string,
  parts: ReadonlyArray<UserPart | UnknownPart>,
): WorkspaceState;
```

### 12.2 Rules

| Event | Reducer rule |
| :--- | :--- |
| any real event with `seq <= lastSeq` | **Ignored** (duplicate). State returned unchanged |
| any real event with `seq > lastSeq + 1` | **Not applied.** Set `needsResume: true`. The client resumes from `lastSeq`. State otherwise unchanged |
| `heartbeat` | State unchanged. Resets the idle timer outside the reducer |
| `run.started` | New run: `status: 'streaming'`, set `runId`, clear tools and text buffers, `statusKey` to the understanding key. Parts from earlier messages stay |
| `agent.thinking` | `statusKey = payload.statusKey` |
| `tool.started` | Add a `ToolRow` with `state: 'running'` |
| `tool.completed` | Mark the row `done` or `failed`. Unknown id: add it as finished |
| `message.delta` | If `ordinal` equals `textBuffers[partId].next`, append and increment. If lower, ignore. If higher, set `needsResume` |
| `workspace.updated` `upsert_part` | Replace `parts[partId]`, clear its `textBuffers` entry, re-sort `order` by `ordinal`. A `map` pin or `comparison` column without a card in `parts` is hidden at render time, not stored |
| `workspace.updated` `remove_part` | Delete from `parts` and `order` |
| `workspace.updated` `set_layout` | `layoutHint = layout` |
| `approval.required` | `pendingApprovalId = approvalId` [FUTURE] |
| `run.completed` | `status: 'completed'`, `terminal`, clear tools, `statusKey` and any unfinalised `textBuffers` |
| `run.failed` | `status = payload.state`, `terminal`, clear `statusKey` and unfinalised `textBuffers` (never committed, so a reload would not show them); keep committed parts |
| after any event | `layout = deriveLayout(parts, layoutHint)` |
| an unknown `type` | Advance `lastSeq`, change nothing |
| unknown fields | Ignored |

`deriveLayout` and its rules table are in
[expo-workspace-integration.md](./expo-workspace-integration.md#10-workspace-layout-modes-proposed).
It is pure and also unit-tested.

History: `GET /ai/conversations/:id` returns messages with their user-visible
parts. `workspaceFromHistory` turns each part into a synthetic `upsert_part`
and folds them with `reduceWorkspace`, with `status: 'idle'` and
`lastSeq: 0`. Because a live stream and the history use the same upsert, a
reload in the middle of a run gives the same workspace as having watched it,
minus the transient status line and tool rows.

## 13. Cancellation

```mermaid
sequenceDiagram
    participant U as User
    participant M as Mobile app
    participant N as NestJS
    participant F as FastAPI
    participant R as Redis
    U->>M: tap Stop
    M->>N: POST /ai/runs/:runId/cancel
    N->>F: POST /v1/runs/:id/cancel (assertion)
    F->>R: SET ai:cancel:id
    F-->>N: 202 run status (still running)
    N-->>M: 202 data RunStatus
    Note over F: run loop sees the flag at the next checkpoint
    F->>F: stop model stream, abort open tool calls
    F->>R: XADD run.failed state cancelled
    R-->>F: events to the open reader
    F-->>N: SSE run.failed
    N-->>M: SSE run.failed state cancelled
    M->>M: show stopped row, keep parts already shown
```

Rules:

- Cancel is an explicit call. A closed connection never cancels a run.
- The flag is the Redis key `ai:cancel:<runId>` (TTL 120 s), set by `RunManager.cancel()` ([agent-runtime.md § 6.4](./agent-runtime.md)). It works across service instances.
- **Checkpoints:** before each planning iteration, before and after each tool batch, and between model stream chunks. A watcher task also polls the flag (proposed: every 500 ms) so a long provider call is interrupted. [OPEN: tune]
- On cancel the runtime aborts the open model stream and in-flight tool HTTP calls, and records each as `failureKind: 'cancelled'`. Parts already committed stay. A text part that was still streaming is **not committed** ([agent-runtime.md § 6.4](./agent-runtime.md)), so the client discards unfinalised text buffers on the terminal event. The assistant message is kept with `status = partial` and the parts already committed, so history equals what the user saw (settled 2026-12-16, same rule in agent-runtime.md § 6.4).
- Terminal event: `run.failed` with `state: 'cancelled'`, `reason: 'cancelled'`.
- Cancelling a terminal run gives `409 AI_RUN_NOT_CANCELLABLE`. Cancel is idempotent: a second cancel on a run that is already cancelling returns 202 with the same state.
- NestJS also cancels a user's active runs when the account is deleted (README: `cancelled`, "or by NestJS on account deletion") before it calls `DELETE /v1/users/{userId}/data`.
- **Deadline** (`AI_RUN_DEADLINE_S`) is the server's own cancel: the runtime ends the run with `run.failed` (`deadline_exceeded`) or, with results, `run.completed` (`partial_results`).

## 14. Sequence diagrams

### 14.1 Normal stream

```mermaid
sequenceDiagram
    participant M as Mobile app
    participant N as NestJS
    participant F as FastAPI
    participant R as Redis
    participant P as Postgres ai schema
    M->>N: POST /ai/conversations/:id/messages with Idempotency-Key
    N->>N: flag, JWT, ai.use, aud app, throttle
    N->>F: POST /v1/conversations/:id/runs with assertion and tool token
    F->>P: insert user message and run (queued)
    F->>R: XADD seq 1 run.started
    F-->>N: 200 text/event-stream
    N-->>M: 200 text/event-stream (no buffering)
    loop agent loop
        F->>R: XADD agent.thinking, tool.started, tool.completed
        R-->>F: XREAD BLOCK
        F-->>N: event bytes
        N-->>M: event bytes
    end
    F->>P: commit place_cards part
    F->>R: XADD workspace.updated upsert_part
    F->>R: XADD message.delta (several)
    F->>P: commit text part and run completed
    F->>R: XADD run.completed
    F-->>N: last event, close
    N-->>M: last event, close
```

### 14.2 Disconnect and resume

```mermaid
sequenceDiagram
    participant M as Mobile app
    participant N as NestJS
    participant F as FastAPI
    participant R as Redis
    M->>N: POST messages
    N->>F: POST runs
    F-->>M: events 1 to 9 (via N)
    Note over M,N: connection drops (tunnel, app in background)
    N->>F: abort upstream reader
    Note over F,R: the run keeps going and keeps writing events 10 to 20
    M->>M: no terminal event seen, lastSeq 9
    M->>N: GET /ai/runs/:runId/events with Last-Event-ID runId:9
    N->>F: GET /v1/runs/:id/events with Last-Event-ID
    F->>R: XRANGE after 9-0
    R-->>F: events 10 to 20
    F-->>N: replay events 10 to 20
    N-->>M: replay events 10 to 20
    F->>R: XREAD BLOCK for live events
    F-->>M: events 21 to 24 then run.completed (via N)
    M->>M: reducer drops any seq at or below lastSeq
```

### 14.3 Cursor expired

```mermaid
sequenceDiagram
    participant M as Mobile app
    participant N as NestJS
    participant F as FastAPI
    participant R as Redis
    participant P as Postgres ai schema
    M->>N: GET /ai/runs/:runId/events with Last-Event-ID runId:9
    N->>F: GET /v1/runs/:id/events
    F->>R: check stream and first entry
    R-->>F: key missing or first seq above 10
    F-->>N: 410 AI_CURSOR_EXPIRED
    N-->>M: 410 AI_CURSOR_EXPIRED
    M->>N: GET /ai/runs/:runId
    N-->>M: run state completed
    M->>N: GET /ai/conversations/:id
    N->>F: GET /v1/conversations/:id
    F->>P: read messages and parts
    P-->>F: committed parts
    F-->>M: history (via N)
    M->>M: workspaceFromHistory, same reducer, run is done
```

### 14.4 Cancel

See [§ 13](#13-cancellation).

## 15. Client behaviour summary

| Situation | Client does |
| :--- | :--- |
| Open the app on a conversation | Fetch history, `workspaceFromHistory`. If the last run is `running`, attach with `GET /ai/runs/:id/events` |
| Send | Make `Idempotency-Key`, refresh the token if needed, `POST messages`, read the stream into the reducer |
| Event arrives | `reduceWorkspace`, persist `lastEventId` in memory for this run |
| Stream ends with a terminal event | Done. Refetch the conversation list |
| Stream ends without one, error, or idle over 40 s | Resume ([§ 11](#11-reconnection-and-resume)) |
| App goes to the background | Close the stream (no cancel). On foreground, resume |
| `410` | Recover from history |
| Tap Stop | `POST cancel`, keep reading until the terminal event |
| Unknown event type | Ignore, advance `lastSeq` |
| Unknown part type or version | Fallback notice |

## 16. Open items

| Item | Status |
| :--- | :--- |
| RN streaming client library | [OPEN] README question 5 |
| Delta coalescing numbers, watcher period, Redis `MAXLEN` | [OPEN] tune in Phase 4; no measurements exist yet |
| Idle timeout of 40 s and NestJS 45 s upstream silence | [OPEN] proposed values, to be tested |
| Heartbeat takes no `seq` | [PROPOSED] decision of this document, to confirm with [fastapi-service-specification.md](./fastapi-service-specification.md) |
| `product_cards` and `approval.required` payloads | [FUTURE] sketched only |

## 17. As built in Phase 4 [EXISTING] (2026-12-17)

- **Bytes.** A stream starts `retry: 3000\n: stream-open\n\n`. An event is `id: <runId>:<seq>\nevent: <type>\ndata: <one-line camelCase JSON envelope>\n\n`. A heartbeat is `event: heartbeat\ndata: {...,"seq":0,"payload":{}}\n\n` with **no `id:` line**. Headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-store`, `X-Accel-Buffering: no`.
- **One path.** `POST .../runs` and `GET .../events` both tail the Redis stream `ai:run:<runId>:events` (entry id `<seq>-0`). `Last-Event-ID` (`<runId>:<seq>`, another run's id is 400 `AI_CURSOR_INVALID`) wins over `?after=`. A cursor needs event `after + 1` still buffered, else 410 `AI_CURSOR_EXPIRED`; no cursor on a finished run with an empty buffer is also 410.
- **Order at the end of a run.** Parts are committed with the terminal state, then one `workspace.updated` `upsert_part` per part, then the terminal event.
- **Delta ordinals** are 0, 1, 2 ... per `partId`.
- Not emitted in v1: `approval.required`, `set_layout`, `remove_part`.
- The wire contract is exported to `services/ai/contracts/schema.json`.
