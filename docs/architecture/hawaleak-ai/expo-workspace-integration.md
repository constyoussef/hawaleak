# Expo workspace integration (consumer app)

Status: **Specification, 2026-12-16. Built in Phase 5 (2026-12-17); see § 20 for what was built and where it differs.** Covers brief § J. Scope is
the consumer app, `apps/mobile`, only. Hawaleak Business and Hawaleak
Delivery get no AI in v1 ([README](./README.md#decisions-this-spec-stands-on),
ADR-074 answer 3).

Event names, part payloads and the reducer are defined in
[streaming-protocol.md](./streaming-protocol.md). Routes and error codes are
in the [README](./README.md#public-routes-nestjs-mobile-facing) and
[nestjs-api-specification.md](./nestjs-api-specification.md). Location rules
are in [location-and-search.md](./location-and-search.md). This document
does not redefine them.

Status tags: **[EXISTING]**, **[PROPOSED]**, **[CHANGE]**, **[OPEN]**,
**[FUTURE]** as in the [README](./README.md#status-legend-used-in-every-document).

**One screen per task.** The founder works on the mobile apps one screen at a
time, with no backend changes inside a UI task
(the founder's "three apps, UI first" direction of 2026-12-16). So
this document specifies contracts and structure. Every screen or entry point
below is a **separate UI task**, to be approved on its own. Nothing here
redesigns an existing screen.

## 1. Conventions inspected [EXISTING]

| Area | What the app does today | Evidence | Consequence for AI |
| :--- | :--- | :--- | :--- |
| Folder layout | Layers, not features: `src/app` (routes), `src/components/<domain>/`, `src/hooks/`, `src/store/`, `src/lib/`, `src/i18n/`, `src/theme/` | `apps/mobile/src` | See [decision § 2](#2-folder-layout-decision-proposed) |
| Server state | TanStack Query v5, hooks per domain (`useBrowse`, `useClaims`, …) | `src/hooks/*.ts` | Conversations and history use Query |
| Client state | zustand stores, one file each, `useXStore.ts` | `src/store/` | One `useAiWorkspaceStore` |
| HTTP | One axios client `api` (`src/lib/api.ts`): base URL `EXPO_PUBLIC_API_URL`, 15 s timeout, `X-App-Version`, Bearer from `useAuthStore`, 426 to the update gate, 401 to a single-flight refresh | `src/lib/api.ts`, `src/lib/refresh.ts` | Non-stream AI calls use `api`. Streams cannot (axios has no stream in RN) |
| Token refresh | `createRefresher` is single-flight. The instance `refreshSession` is private inside `api.ts` | `src/lib/api.ts` | A small export is needed ([§ 5](#5-token-refresh-before-a-stream-proposed-change)) |
| Feature flag | `useOnlineClaims` reads `GET /health` into query key `['config','onlineClaims']` | `src/hooks/useClaims.ts` | `useAiEnabled` follows the same pattern |
| Location | `useUserLocation` asks permission **on mount**, uses `getLastKnownPositionAsync({ maxAge: 5 min, requiredAccuracy: 500 })`, then `getCurrentPositionAsync(Balanced)`, null on denial | `src/hooks/useUserLocation.ts` | AI needs an **on-demand** variant ([§ 15](#15-location-permission-proposed)) |
| Area picker | `src/app/areas.tsx` and `useAreaStore` (slug) | `src/store/useAreaStore.ts` | The fallback when location is denied |
| Map | `PlacesMap` takes `PublicPlace[]`. `loadMapbox()` returns null without a public token or native module, and screens fall back to a list | `src/components/map/PlacesMap.tsx`, `src/lib/mapbox.ts` | `AiMap` reuses `PlacesMap` and the same fallback |
| Actions | `openDirections` (`src/lib/directions.ts`), `callPlace`, `whatsappPlace` (`src/lib/contact.ts`), `useSavedStore` (device-local) | those files | Client actions reuse them. No server approval |
| i18n | `@hawaleak/i18n`: `defineSource` (ar) and `defineLocale` (en), catalogues in `src/i18n/*.ts`; default locale `ar`, RTL | `src/i18n/account.ts`, `packages/i18n` | Strings go in `src/i18n/ai.ts`, both locales |
| Theme | `src/theme/tokens.ts` on `@hawaleak/tokens`. Tests forbid colour literals and raw typography | `docs/design/README.md`, `src/theme` | New components use tokens only |
| AppState | `useUsageLifecycle` listens to `AppState` | `src/hooks/useUsageLifecycle.ts` | Same API for stream close and resume |
| Streaming | **None.** No SSE, no polyfill | whole app | New dependency decision ([§ 4](#4-the-stream-client-proposed)) |
| Sign-in | Anonymous by default. Sign-in is for staff and owners today (`src/app/login.tsx`). A consumer sign-in is [OPEN question 1](./README.md#open-questions) | `src/store/useAuthStore.ts` | AI is gated on a session ([§ 14](#14-sign-in-gate-and-the-ai-flag-proposed)) |
| Design | "Mada" identity for the mobile apps ([ADR-048](../../decisions/ADR-048.md)); `docs/design/README.md` is the reference for the web only | `docs/design/README.md` | Visual detail is decided in each UI task. Rules that carry over: colour is for status, closed is grey never red, no emoji for types |
| Tests | jest-expo, `@testing-library/react-native`; tests mock `@/lib/api` | `src/**/__tests__` | Same, plus a fake stream client |

## 2. Folder layout decision [PROPOSED]

The inspection shows the app has **no `features/` folder**: every domain is
split by layer. A `features/` folder would be the only one of its kind and
would not match the `@/` import habits, the test layout (`__tests__` next to
code) or the way reviewers find things.

**Decision: follow the existing layers.** The [README layout table](./README.md#repository-layout) uses this layout.

```text
apps/mobile/src/
  app/ai/
    index.tsx                  # history screen (route /ai)
    [conversationId].tsx       # workspace screen (route /ai/:conversationId)
    new.tsx                    # new conversation, optional ?q= seed
  components/ai/
    AiMessage.tsx
    AiComposer.tsx
    PartRenderer.tsx           # registry lookup
    partRegistry.ts            # (type, schemaVersion) -> component
    PlaceResults.tsx           # place_cards
    ProductResults.tsx         # [FUTURE]
    AiMap.tsx
    Comparison.tsx
    ToolStatus.tsx
    ApprovalRequest.tsx        # [FUTURE]
    ActionBar.tsx
    ClarificationCard.tsx
    NoticeRow.tsx
    EmptyState.tsx
    ErrorState.tsx
    __tests__/
  hooks/
    useAiEnabled.ts            # flag from GET /health + session
    useAiConversations.ts      # list, rename, archive, delete
    useAiConversation.ts       # one conversation, history pages
    useAiRun.ts                # send, resume, cancel; drives the store
    useAiLocation.ts           # on-demand location context
  store/
    useAiWorkspaceStore.ts     # zustand: run state, reducer state
  lib/ai/
    api.ts                     # axios calls (non-stream)
    streamClient.ts            # AiStreamClient implementation
    sseParser.ts               # bytes -> SSE frames (transport-independent)
    decode.ts                  # unknown -> AiStreamEvent | null, decodePart
    reducer.ts                 # reduceWorkspace, workspaceFromHistory
    layout.ts                  # deriveLayout, selectEffectiveLayout
    errors.ts                  # error code -> i18n key and action
    locationContext.ts         # build the LocationContext
    __tests__/
  i18n/
    ai.ts                      # ar source + en locale
```

- Types come from `packages/types/src/ai/` (`@hawaleak/types`), not from the app. The reducer stays in the app because only the consumer app runs it.
- The hooks folder is flat today, so hooks stay flat with an `Ai` prefix (`useAiRun`), not in a `hooks/ai/` subfolder.
- `src/app/ai/` is a routes folder like `src/app/place/` and `src/app/owner/`.

## 3. Architecture of the client [PROPOSED]

```mermaid
flowchart TD
    Screen["Workspace screen<br/>app/ai/[conversationId]"] --> UseRun["useAiRun"]
    Screen --> UseConv["useAiConversation<br/>TanStack Query"]
    Screen --> Layout["selectEffectiveLayout"]
    UseRun --> Store["useAiWorkspaceStore<br/>zustand"]
    UseRun --> Stream["AiStreamClient"]
    UseRun --> RestApi["lib/ai/api.ts<br/>axios api"]
    Stream --> Transport["SseTransport<br/>expo/fetch or SSE library"]
    Stream --> Parser["sseParser and decode"]
    Parser --> Reducer["reduceWorkspace<br/>pure"]
    Reducer --> Store
    UseConv --> History["workspaceFromHistory"]
    History --> Reducer
    Store --> Parts["PartRenderer<br/>registry"]
    Layout --> Parts
    Parts --> Cards["PlaceResults, AiMap,<br/>Comparison, ActionBar,<br/>NoticeRow, ClarificationCard"]
```

Why this shape: the reducer is pure and has no React or network code, so
the same function serves live events, resume and history, and it is
testable with no mocks.

## 4. The stream client [PROPOSED]

The app has no streaming client. RN's global `fetch` historically doesn't
expose a readable body. The choice between Expo's `expo/fetch` streaming
and a small SSE library is **[OPEN] README question 5**, and a new
dependency needs founder approval. The design below makes the choice a
one-file swap.

```ts
// apps/mobile/src/lib/ai/streamClient.ts

import type { AiStreamEvent, TerminalEvent } from '@hawaleak/types';

export type LocationContext =
  | { mode: 'gps'; lat: number; lng: number; accuracyM: number; capturedAt: string }
  | { mode: 'area'; areaSlug: string }
  | { mode: 'none' };
// Defined once in location-and-search.md; repeated here only as an import.

export interface OpenStreamParams {
  conversationId: string;
  text: string;
  idempotencyKey: string;        // uuid, made when the user taps send
  location: LocationContext;
  locale: 'ar' | 'en';
}

export interface ResumeStreamParams {
  runId: string;
  afterSeq: number | null;       // null: replay what the server has
}

export type AiClientErrorCode =
  | 'AI_DISABLED' | 'AI_AUDIENCE_NOT_ALLOWED' | 'AI_CONVERSATION_NOT_FOUND'
  | 'AI_RUN_NOT_FOUND' | 'AI_RUN_ACTIVE' | 'AI_TOO_MANY_ACTIVE_RUNS'
  | 'AI_RATE_LIMITED' | 'AI_BUDGET_EXCEEDED' | 'AI_IDEMPOTENCY_CONFLICT'
  | 'AI_RUN_NOT_CANCELLABLE' | 'AI_UNAVAILABLE' | 'AI_CURSOR_EXPIRED'
  | 'AI_LOCATION_INVALID';

export type AiClientError =
  | { kind: 'http'; status: number; code: AiClientErrorCode | null; retryAfterS: number | null }
  | { kind: 'network' }
  | { kind: 'protocol'; detail: string }; // bad frame, bad JSON

export type StreamEnd =
  | { kind: 'terminal'; event: TerminalEvent }
  | { kind: 'closed_early' }           // closed with no terminal event
  | { kind: 'idle_timeout' }           // no frame, not even a heartbeat, for 40 s
  | { kind: 'error'; error: AiClientError }
  | { kind: 'aborted' };               // our own close()

export interface AiStreamHandlers {
  onEvent: (event: AiStreamEvent) => void;
  onEnd: (end: StreamEnd) => void;
}

export interface AiStreamHandle {
  /** Stops reading. Does NOT cancel the run on the server. */
  close: () => void;
}

export interface AiStreamClient {
  /** POST /ai/conversations/:id/messages, then read the stream. */
  open: (params: OpenStreamParams, handlers: AiStreamHandlers) => AiStreamHandle;
  /** GET /ai/runs/:runId/events with Last-Event-ID. */
  resume: (params: ResumeStreamParams, handlers: AiStreamHandlers) => AiStreamHandle;
  /** Closes every open handle. Used on sign-out and on background. */
  close: () => void;
}
```

Two internal layers keep the choice small:

```ts
// The only part that differs between expo/fetch and an SSE library.
export interface SseFrame {
  id?: string;
  event?: string;
  data: string;       // joined data lines
  retry?: number;
}

export interface SseRequest {
  method: 'GET' | 'POST';
  path: string;                       // e.g. /ai/runs/:id/events
  headers: Record<string, string>;    // Authorization, Last-Event-ID, Idempotency-Key, X-App-Version
  body?: string;                      // JSON
}

export interface SseTransport {
  /** Rejects with AiClientError on a non-2xx status or a network failure. */
  connect: (req: SseRequest, signal: AbortSignal) => AsyncIterable<SseFrame>;
}
```

- `streamClient.ts` builds headers (the same ones `api.ts` adds: `Authorization`, `X-App-Version`, `X-Client-Supports`), calls the transport, runs `decode(frame)`, hands events to the handler, and decides the `StreamEnd`.
- **`expo/fetch` adapter:** `fetch(url, { method, headers, body, signal })`, then `response.body.getReader()`, a UTF-8 decoder in streaming mode and the shared `sseParser`. **[OPEN]** confirm in a Phase 5 spike that the Hermes runtime in RN 0.86 has a streaming `TextDecoder`; if not, the adapter decodes bytes by hand.
- **SSE-library adapter:** wraps the library's event callbacks into the same `AsyncIterable<SseFrame>`. It must support POST with a body and custom headers. A library that only supports GET cannot open the send route, and the design would then need a send-then-attach split. That split is **not** proposed: it costs a round trip and an extra run-id lookup.
- The 40 s idle timer and the `StreamEnd` decisions live in `streamClient.ts`, above the transport, so both transports behave the same.
- A frame whose JSON fails to decode ends the stream with `{ kind: 'error', error: { kind: 'protocol' } }`. An unknown `type` with a valid envelope is passed on (the reducer ignores it).
- Decoding is a hand-written type guard (`decodeEvent(raw: unknown): AiStreamEvent | null`) that checks the envelope and the `type`. `@hawaleak/types` uses `zod` once today; whether to use it for decode is **[OPEN]**, and it would be a dependency of the app.

## 5. Token refresh before a stream [PROPOSED] [CHANGE]

A stream request **cannot be retried halfway**: a 401 on a stream is
terminal for that request, and replaying a POST that already started a run is
wrong. So the token must be fresh **before** `open` or `resume`.

```ts
// apps/mobile/src/lib/api.ts  [CHANGE]: export one function.
export async function ensureFreshAccessToken(minSecondsLeft = 30): Promise<string | null>;
```

Behaviour:

1. Read `useAuthStore.getState().token`. Decode its `exp` (base64 payload, no signature check; the server is the authority).
2. If more than `minSecondsLeft` remain, return it.
3. Otherwise call the existing single-flight `refreshSession` (from `createRefresher`, `src/lib/refresh.ts`). It returns the new access token, or `null` if the session is over (then sign out, as the 401 interceptor does).
4. Network errors from refresh keep the session and surface as `{ kind: 'network' }`.

The 15-minute access TTL (`ACCESS_TOKEN_TTL`) is far longer than a run
(40 s deadline), so a token that is valid at `open` stays valid for the whole
stream. The server checks the token once, when the stream opens.

On resume, the same function runs first. A 401 on resume that survives a
refresh ends in the sign-in state; the run is not lost, it just can't be
watched until the user signs in again (history shows it).

## 6. Non-stream API calls [PROPOSED]

`lib/ai/api.ts` wraps the `api` axios instance. Responses are `{ data }`
(README repo rules). Types come from `@hawaleak/types`.

| Function | Route |
| :--- | :--- |
| `createConversation()` | `POST /ai/conversations` |
| `listConversations({ cursor, limit, status })` | `GET /ai/conversations` |
| `getConversation(id, { beforeMessageId, limit })` | `GET /ai/conversations/:id` |
| `renameConversation(id, title)` / `setConversationStatus(id, status)` | `PATCH /ai/conversations/:id` |
| `deleteConversation(id)` | `DELETE /ai/conversations/:id` |
| `deleteAllConversations()` | `DELETE /ai/conversations` |
| `getRun(runId)` | `GET /ai/runs/:runId` |
| `cancelRun(runId)` | `POST /ai/runs/:runId/cancel` |

The 15 s axios timeout is fine for these. A 401 refreshes through the
existing interceptor. `api` is mocked in tests, as everywhere in the app.

## 7. Conversation state (server state, TanStack Query) [PROPOSED]

| Query key | Data | Notes |
| :--- | :--- | :--- |
| `['ai','conversations', { status }]` | `useInfiniteQuery`, cursor from `nextCursor` | History list. `status` is `active` or `archived`. The README writes the base key as `['ai','conversations']`; the filter is a third element so the base key invalidates all |
| `['ai','conversation', id]` | `useInfiniteQuery` over `beforeMessageId` pages | Messages with user-visible parts, newest page first |
| `['ai','run', runId]` | `getRun` | Only used for recovery after `410`, and for the "run in progress" check on open |
| `['config','ai']` | `GET /health` → `ai` boolean | Same pattern as `['config','onlineClaims']` |

Mutations and what they invalidate:

| Mutation | On success |
| :--- | :--- |
| rename, archive, unarchive | Update the item in `['ai','conversations']` caches, then invalidate |
| delete one | Remove from the caches, remove `['ai','conversation', id]`, go back to history |
| delete all | `removeQueries(['ai'])` except `['config','ai']` |
| run completed or failed | Invalidate `['ai','conversations']` (activity time, title) and `['ai','conversation', id]` |

`staleTime` is short for the list (proposed: 30 s) and `Infinity` for a
finished conversation's messages while the screen is open, because parts
never change after commit. Query cache is memory only: **conversation text is
never written to AsyncStorage**. The server keeps it
([ADR-074](../../decisions/ADR-074.md)); the device does not need a copy.

## 8. Run state (client state, zustand) [PROPOSED]

`useAiWorkspaceStore` holds the reducer's `WorkspaceState`
([streaming-protocol.md § 12](./streaming-protocol.md#12-workspace-reconstruction))
plus what only the UI cares about.

```ts
interface AiWorkspaceStoreState {
  workspace: WorkspaceState;                // from the reducer
  activeIdempotencyKey: string | null;      // for retrying one send
  pendingUserText: string | null;           // shown at once, before run.started
  connection: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'lost';
  reconnectAttempt: number;
  selectedPlaceId: string | null;           // user tapped a card
  layoutOverride: WorkspaceLayoutMode | null; // user toggled list/map
  mapAvailable: boolean;                    // loadMapbox() !== null
}

interface AiWorkspaceStoreActions {
  dispatchEvent: (event: AiStreamEvent) => void; // workspace = reduceWorkspace(workspace, event)
  loadHistory: (conversationId: string, parts: ReadonlyArray<UserPart | UnknownPart>) => void;
  startSend: (text: string, idempotencyKey: string) => void;
  setConnection: (c: AiWorkspaceStoreState['connection'], attempt?: number) => void;
  selectPlace: (placeId: string | null) => void;
  setLayoutOverride: (mode: WorkspaceLayoutMode | null) => void;
  reset: () => void;                        // sign-out, conversation switch
}
```

- One store, one **foreground** run at a time (the server allows `AI_MAX_ACTIVE_RUNS_PER_USER=2`, but the screen watches one).
- `layoutOverride` and `selectedPlaceId` reset on `run.started`.
- On sign-out and on deleting all conversations, `reset()` runs and the stream client closes.
- The store is not persisted (the app's `useUsageStore` and others persist; this one deliberately doesn't).

## 9. Message and part rendering [PROPOSED]

An assistant message is a list of parts in `ordinal` order. A user message is
one `text` part. The workspace shows **the latest assistant message**
adaptively ([§ 10](#10-workspace-layout-modes-proposed)); older messages stay in the
conversation column.

### Registry

```ts
import type { ComponentType } from 'react';
import type { UserPart, UnknownPart, UserPartType } from '@hawaleak/types';

type PartOf<TType extends UserPartType> = Extract<UserPart, { type: TType }>;

export interface PartRenderProps<TPart extends UserPart | UnknownPart> {
  part: TPart;
  /** Only parts of this message, for cross-references (map pins -> cards). */
  siblings: ReadonlyArray<UserPart | UnknownPart>;
  isLive: boolean;               // the run that made it is still streaming
}

export type PartRegistry = {
  [K in UserPartType]?: Readonly<Record<number, ComponentType<PartRenderProps<PartOf<K>>>>>;
};

export function resolvePartComponent(
  registry: PartRegistry,
  part: UserPart | UnknownPart,
): ComponentType<PartRenderProps<UserPart | UnknownPart>> /* never undefined: falls back */;
```

Lookup is `registry[part.type]?.[part.schemaVersion]`. If missing, the
**fallback** is `NoticeRow` with `ai.part.unsupported`. The fallback never
throws and never hides sibling parts. If the unknown part is the only part
and the message has no `text`, `ErrorState` offers "update the app" (link to
the store page, as the update gate does).

v1 registry:

| Type | Version | Component |
| :--- | :--- | :--- |
| `text` | 1 | `AiMessage` text block |
| `status` | 1 | `NoticeRow` (info) |
| `place_cards` | 1 | `PlaceResults` |
| `product_cards` | 1 | `ProductResults` [FUTURE] |
| `map` | 1 | `AiMap` |
| `comparison` | 1 | `Comparison` |
| `action_proposal` | 1 | `ActionBar` |
| `clarification` | 1 | `ClarificationCard` |
| `notice` | 1 | `NoticeRow` |
| `error` | 1 | `ErrorState` (inline) |

Rendering rules:

- All strings from places, businesses or the model render as **plain `<Text>`**. No markdown. No auto-linking.
- `status` text and tool rows render by key through `useT()`. A missing key shows the key's last segment, never a blank.
- While a text part is streaming, the live buffer from `workspace.textBuffers` is shown; the final `upsert_part` replaces it.
- A card shows distance as "about N km" with a straight-line label ([ADR-050](../../decisions/ADR-050.md)); `null` hides the distance.
- Open status uses the same wording and colours as the rest of the app (open = green, closed = grey, never red). Hours text comes from `openNow`, `closesAt`, `opensAt` in the part. The client does not recompute open status.

## 10. Workspace layout modes [PROPOSED]

The workspace is **adaptive**, not a fixed chat column. The layout mode is
chosen by pure functions, from parts and a few user choices.

Modes: `conversation`, `results`, `map`, `comparison`, `detail`
(`WorkspaceLayoutMode`, defined in [streaming-protocol.md](./streaming-protocol.md#3-typescript-contract-proposed)).

| Mode | What the screen shows |
| :--- | :--- |
| `conversation` | Messages column and composer. Status line and tool rows while running. The answer text, a clarification or notices |
| `results` | Messages column collapsed to the latest text, with the **result list** (`PlaceResults`) as the main area, `ActionBar` beneath |
| `map` | `AiMap` as the main area with a bottom sheet of the ranked results. A list toggle returns to `results` |
| `comparison` | `Comparison` table as the main area, results list as a strip |
| `detail` | One place expanded: hours, contact, `ActionBar`. A "back to results" control |

Rules, applied top to bottom; the first match wins. `deriveLayout` is pure and
is part of the reducer; `selectEffectiveLayout` adds the user's choices and the
device ([streaming-protocol.md § 12](./streaming-protocol.md#12-workspace-reconstruction)).

| # | Condition on the latest assistant message | `deriveLayout` returns |
| :--- | :--- | :--- |
| 1 | A `clarification` part exists and no `place_cards` | `conversation` |
| 2 | A `comparison` part exists | `comparison` |
| 3 | A `place_cards` part with exactly one item **and** an `action_proposal` for that place | `detail` |
| 4 | A `map` part and a `place_cards` part exist; `layoutHint` is `results` | `results` |
| 5 | A `map` part and a `place_cards` part exist (hint is anything else or null) | `map` |
| 6 | A `place_cards` part exists | `results` |
| 7 | `layoutHint` names a mode whose parts exist (never forces a mode without its parts) | that mode |
| 8 | Otherwise (text, status, notice, error only) | `conversation` |

`selectEffectiveLayout(workspace, ui)` then applies, in order:

1. `ui.selectedPlaceId` set and that place is in a `place_cards` part: `detail`.
2. `ui.layoutOverride` set and valid for the parts: that mode.
3. Derived layout is `map` but `ui.mapAvailable` is false: `results` (the list fallback; the same rule as `loadMapbox()` null elsewhere in the app).
4. Otherwise the derived layout.

The mode never changes while the user is dragging or scrolling a list: a
layout change that arrives mid-interaction is queued until the gesture ends
(UI task detail). Transitions are short and respect "reduce motion".

## 11. History screen [PROPOSED]

Route `/ai`. Reads `['ai','conversations']`.

- List: title, last activity time, newest first, cursor pagination (`FlatList` `onEndReached`).
- Row actions: rename, archive, delete. Delete asks to confirm. "Delete all" lives at the bottom or in the screen menu, with a stronger confirm.
- A short line says conversations are linked to the account and kept until deleted ([ADR-074](../../decisions/ADR-074.md), README open question 4). **Wording needs the founder's privacy review before release.**
- Archived conversations are under a filter chip.
- Opening a row goes to `/ai/:conversationId`, which fetches the newest page of messages, runs `workspaceFromHistory`, and, if the last run is `running`, attaches with `resume` (no cursor).
- Empty state: `ai.history.empty` with a button to start one.
- Signed out: no list; the sign-in prompt ([§ 14](#14-sign-in-gate-and-the-ai-flag-proposed)).

## 12. Cancellation [PROPOSED]

- While a run is `streaming`, the composer's send button becomes **Stop**.
- Tap: call `cancelRun(runId)` and **keep the stream open**. The stream ends with `run.failed` (`state: 'cancelled'`). Only then does the UI leave the streaming state. This keeps the screen equal to what the server stored.
- `409 AI_RUN_NOT_CANCELLABLE` means the run just finished: ignore the error and let the terminal event or a `getRun` refresh settle the screen.
- If the stream is already gone (connection `lost`), Stop calls `cancelRun`, then `getRun` until terminal (2 tries, 1 s apart), then refetches history.
- Closing the screen or backgrounding the app never calls cancel ([§ 13](#13-reconnection-and-app-state-proposed)).
- Sending a new message is disabled while a run is active (the server would answer `409 AI_RUN_ACTIVE`).

## 13. Reconnection and app state [PROPOSED]

```mermaid
sequenceDiagram
    participant S as Screen
    participant H as useAiRun
    participant C as AiStreamClient
    participant A as AppState
    S->>H: send(text)
    H->>H: ensureFreshAccessToken
    H->>C: open(params)
    C-->>H: events, reducer applies each
    A->>H: change to background
    H->>C: close()
    Note over H: lastSeq is kept in the store
    A->>H: change to active
    H->>H: ensureFreshAccessToken
    H->>C: resume(runId, afterSeq lastSeq)
    C-->>H: replayed then live events
    C-->>H: terminal event
    H->>S: done, refresh queries
```

Rules:

1. **Background:** `AppState` goes to `background` or `inactive` for more than a short grace (proposed 5 s, to ignore the notification shade): close the stream, set `connection: 'idle'`, keep `lastSeq`. The run continues on the server. Do not cancel.
2. **Foreground:** if the store holds a run that is not terminal, `ensureFreshAccessToken`, then `resume({ runId, afterSeq: lastSeq })`. If the run is terminal on the server, the replay delivers its terminal event, or `410` leads to recovery from history.
3. **Network loss, idle timeout, early close:** backoff 1 s, 2 s, 4 s, 8 s (with jitter), at most 5 attempts, as in [streaming-protocol.md § 11](./streaming-protocol.md#11-reconnection-and-resume). The UI shows "reconnecting…" (`ai.connection.reconnecting`) after the first failed attempt, not before.
4. **After the attempts are used up:** `connection: 'lost'`. The UI shows `ErrorState` with a "Check again" button that runs recovery: `getRun`, then history.
5. **`410 AI_CURSOR_EXPIRED`:** recovery from history, silently. No error shown unless the run itself failed.
6. **`needsResume` from the reducer** (a gap in `seq`): close and resume from `lastSeq` at once.
7. **Screen unmount:** close the stream. If the user comes back to the conversation, the screen attaches again as in "Opening a row" ([§ 11](#11-history-screen-proposed)).
8. On sign-out: `reset()` and close.

## 14. Sign-in gate and the AI flag [PROPOSED]

```ts
// hooks/useAiEnabled.ts
export interface AiAccess {
  /** GET /health says ai: true (query ['config','ai']). */
  flagOn: boolean;
  /** A session exists in useAuthStore (token and user). */
  signedIn: boolean;
}
export function useAiAccess(): AiAccess;
```

| `flagOn` | `signedIn` | Entry point shows |
| :--- | :--- | :--- |
| false | any | **Nothing.** No hint that AI exists |
| true | false | The entry, and a tap opens the existing sign-in route (`/login`) with a one-line reason (`ai.signIn.reason`). No AI screen opens |
| true | true | The entry, and a tap opens the AI screen |

- While `['config','ai']` is loading, or `/health` fails, treat the flag as off.
- The API still enforces `aud === 'app'` and `ai.use`; the client gate is only for the experience. A `403 AI_AUDIENCE_NOT_ALLOWED` shows `ai.error.notAllowed`.
- **Entry points (settled 2026-12-16):** entry points show whenever `/health` says `ai: true`; a signed-out user who taps one gets the sign-in prompt (ADR-074, [README § Feature flag](./README.md#feature-flag)).
- **[OPEN]** Which sign-in the prompt leads to depends on [README open question 1](./README.md#open-questions). The consumer app has no consumer sign-in today (`/login` serves staff and owners).
- The AI feature is **optional**: if the API's AI flag is off or FastAPI is down, nothing else in the app changes ([system-architecture.md](./system-architecture.md)).

## 15. Location permission [PROPOSED]

Rules ([ADR-071](../../decisions/ADR-071.md), [location-and-search.md](./location-and-search.md)):
foreground only, ask only when the intent needs it, never background, manual
fallback.

- **The AI screen never asks for permission by itself.** `useUserLocation` asks on mount, so it is **not used** on the AI screen. A new on-demand `useAiLocation` calls the same Expo APIs (`getForegroundPermissionsAsync` first, `requestForegroundPermissionsAsync` only on user action).
- **Each send** builds a `LocationContext`:
  1. Permission already granted: read a fix (`getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 })`, else `getCurrentPositionAsync(Balanced)`) and send `mode: 'gps'` with `lat`, `lng` rounded to 5 decimals, `accuracyM`, `capturedAt`.
  2. Not granted, but the user picked an area (`useAreaStore` slug): `mode: 'area'`.
  3. Otherwise `mode: 'none'`.
- **The agent asks.** If the request needs a place and the context is `none` or too old, the agent sends a `clarification` part with `askFor: 'location'`. `ClarificationCard` then shows two buttons: **Use my location** (this is the one place that calls `requestForegroundPermissionsAsync`) and **Choose an area** (opens `/areas`). The reply is sent as a new message with the new context.
- **Denied** (including `canAskAgain: false`): show only "Choose an area". Offer "Open settings" as a quiet link when `canAskAgain` is false.
- **Stale fix** (older than 5 minutes at send time): refresh once, then send. If it fails, fall back to `area` or `none`.
- **Never** call `watchPositionAsync`, background location, or geofencing. No `UIBackgroundModes: location`.
- Coordinates are held in memory for the call only. They are not written to AsyncStorage or the query cache, and not logged.
- `AI_LOCATION_INVALID` (400): drop the GPS context, ask for an area.

## 16. Error handling [PROPOSED]

`lib/ai/errors.ts` maps a code or a failure to an i18n key and an action.
Codes are the [README table](./README.md#error-codes-upper_snake-in-the-code-field).

| Source | UI key | Action |
| :--- | :--- | :--- |
| `AI_DISABLED` (404, no code) | `ai.error.unavailable` | Mark `['config','ai']` false; hide entries |
| `AI_AUDIENCE_NOT_ALLOWED` | `ai.error.notAllowed` | None; log |
| `AI_CONVERSATION_NOT_FOUND` | `ai.error.conversationGone` | Go to history, invalidate |
| `AI_RUN_NOT_FOUND` | `ai.error.conversationGone` | Refetch the conversation |
| `AI_RUN_ACTIVE` | `ai.error.runActive` | Refetch the conversation and attach to the active run |
| `AI_TOO_MANY_ACTIVE_RUNS` | `ai.error.tooManyRuns` | Wait and retry by hand |
| `AI_RATE_LIMITED` | `ai.error.rateLimited` | Disable send until `Retry-After` if sent |
| `AI_BUDGET_EXCEEDED` | `ai.error.dailyLimit` | No retry today |
| `AI_IDEMPOTENCY_CONFLICT` | `ai.error.generic` | New key, one automatic retry, else show |
| `AI_RUN_NOT_CANCELLABLE` | none | Refresh the run, say nothing |
| `AI_UNAVAILABLE` (503) | `ai.error.unavailable` | Retry button. Say the rest of the app works |
| `AI_CURSOR_EXPIRED` | none | Silent recovery from history |
| `AI_LOCATION_INVALID` | `ai.error.locationInvalid` | Ask for an area |
| network error | `ai.error.offline` | Retry button |
| 401 after a failed refresh | none | Existing interceptor signs out; show the sign-in prompt |
| 426 | none | Existing update gate |
| `run.failed` `errorKey` | the key in the event | By `retryable` and `state` ([streaming-protocol.md § 6.9](./streaming-protocol.md#69-runfailed)) |

Failure displays: a **run** failure shows inline `ErrorState` in the
message with a retry that sends the same text with a **new**
`Idempotency-Key`. A **load** failure (history) shows `ErrorState` for the
screen. Text never exposes codes, ids or stack traces. Sentry is not in the
mobile app today ([EXISTING] facts); adding it is out of scope.

## 17. Component contracts [PROPOSED]

All components take their strings through `useT()` and their colours and
spacing from `@/theme`. Props are plain data plus callbacks. Types
`PlaceCardItem`, `MapPin`, `ComparisonRow` and others come from
[streaming-protocol.md § 5](./streaming-protocol.md#5-user-visible-parts-proposed).

```ts
import type {
  UserPart, UnknownPart, PlaceCardItem, ProductCardItem, MapPayload,
  ComparisonPayload, ActionProposalItem, ClarificationPayload, NoticePayload,
  ToolRow, WorkspaceRunStatus, ClientAction,
} from '@hawaleak/types';

/** One assistant or user message: its parts, in order. */
export interface AiMessageProps {
  role: 'user' | 'assistant';
  parts: ReadonlyArray<UserPart | UnknownPart>;
  /** Live text for a still-streaming text part, by partId. */
  liveText: Readonly<Record<string, string>>;
  isLive: boolean;
}

/** Business results (place_cards). */
export interface PlaceResultsProps {
  items: ReadonlyArray<PlaceCardItem>;
  headingKey?: string;
  searchedRadiusKm: number | null;
  selectedPlaceId: string | null;
  onSelect: (placeId: string) => void;     // opens detail mode
  onAction: (action: ClientAction, item: PlaceCardItem) => void;
}

/** [FUTURE: catalog, ADR-059] */
export interface ProductResultsProps {
  items: ReadonlyArray<ProductCardItem>;
  onSelectPlace: (placeId: string) => void;
}

/** Reuses PlacesMap. List fallback when loadMapbox() is null. */
export interface AiMapProps {
  payload: MapPayload;
  cards: ReadonlyArray<PlaceCardItem>;     // pins without a card are dropped
  userLocation: { lat: number; lng: number } | null; // from the client, never from the server
  selectedPlaceId: string | null;
  onSelect: (placeId: string) => void;
  /** True when loadMapbox() returned null: render PlaceResults instead. */
  fallbackToList: boolean;
  padding: { top: number; bottom: number };
}

export interface ComparisonProps {
  payload: ComparisonPayload;
  cards: ReadonlyArray<PlaceCardItem>;
  onSelect: (placeId: string) => void;
}

/** One row per tool call. Execution states use the statusKey from the event. */
export interface ToolStatusProps {
  rows: ReadonlyArray<ToolRow>;
  /** The single agent.thinking status line. */
  statusKey: string | null;
  runStatus: WorkspaceRunStatus;
}

/** [FUTURE] No v1 tool needs approval. */
export interface ApprovalRequestProps {
  approvalId: string;
  summaryKey: string;
  summaryParams: Readonly<Record<string, string | number>>;
  expiresAt: string;
  onApprove: () => void;
  onDecline: () => void;
}

export interface EmptyStateProps {
  kind: 'no_conversations' | 'no_results' | 'first_use';
  /** no_results only: the last radius searched, for the wording. */
  searchedRadiusKm?: number | null;
  onPrimary?: () => void;      // e.g. widen by hand, start a conversation
}

export interface ErrorStateProps {
  errorKey: string;
  retryable: boolean;
  placement: 'screen' | 'inline';
  onRetry?: () => void;
}

/** action_proposal. A tap runs the action in the app. */
export interface ActionBarProps {
  items: ReadonlyArray<ActionProposalItem>;
  places: Readonly<Record<string, PlaceCardItem>>; // by placeId, for names and phones
  onRun: (item: ActionProposalItem) => void;
}

export interface ClarificationCardProps {
  payload: ClarificationPayload;
  onChoose: (optionId: string) => void;
  onUseMyLocation: () => void;       // only when askFor === 'location'
  onChooseArea: () => void;          // only when askFor === 'location'
  onFreeText: () => void;            // focuses the composer
}

export interface NoticeRowProps {
  payload: NoticePayload;
}
```

Notes per component:

- **`ActionBar`.** Each item maps to an existing helper: `open_place` → router push to `/place/[id]`; `directions` → `openDirections` (and its usage event); `call` and `whatsapp` → `callPlace`, `whatsappPlace`; `save_place` → `useSavedStore`. The client checks the `placeId` is in the message's cards before running anything. An action the phone can't do (no phone number) is not shown. No server round trip, no approval.
- **`PlaceResults`.** Each card shows: name (Arabic first in `ar`), category, "about N km (straight line)", open status, a `matchReason` hint, a confidence label (`ai.confidence.*`), and the availability line (`ai.availability.*`). The availability line for `unknown` **never** reads as a yes ([location-and-search.md](./location-and-search.md#10-availability)). When the same message has a `medicineUnknown` notice, the card hides the confidence label (a pharmacy is shown as a pharmacy, never as a place that "may have" the medicine).
- **`AiMap`.** Builds `PublicPlace`-shaped minimal objects from the cards for `PlacesMap`. **[CHANGE]** `PlacesMap` types its `places` prop as full `PublicPlace[]`; the UI task either narrows that prop to the fields it uses or builds adapters. Pins come from `payload.pins`; the user dot comes from the device. No server-sent coordinates for the user.
- **`ToolStatus`.** Shows the status line and, while running, up to 4 tool rows (`running`, `done`, `failed`) by key. It never shows tool inputs. Collapses when the run ends.
- **`EmptyState`.** "No results" is an honest message, with the radius searched, and a hint to try another word or area. It never suggests a fake place.

## 18. Entry points [PROPOSED]

Hybrid: AI is reachable from several places, none replaces existing
behaviour. **Each entry is a separate UI task** and needs approval under the
"one screen per task" rule. This document only fixes what the entry passes to
the AI screen.

| Entry | Where | Behaviour | Passes |
| :--- | :--- | :--- | :--- |
| "Ask Hawaleak" row | `src/app/search.tsx`, shown when a search returns no or few results (threshold set in the UI task) | Opens `/ai/new?q=<text>` | The search text as a **prefilled** composer message. The user taps send; nothing is sent automatically |
| Home entry | Home tab | Opens `/ai` or `/ai/new` | Nothing |
| Place page | `place/[id]` | "Ask about this place" [OPEN: needs a context field in the send API, see [nestjs-api-specification.md](./nestjs-api-specification.md)] | A `placeId` |
| Profile / account | Profile tab | "My conversations" opens `/ai` and the delete-all control | Nothing |

All entries use `useAiAccess` ([§ 14](#14-sign-in-gate-and-the-ai-flag-proposed)).
The existing search keeps its behaviour. The AI never replaces search; it
sits next to it.

## 19. i18n keys [PROPOSED]

Catalogue `ai` in `apps/mobile/src/i18n/ai.ts`. `ar` is the source (Egyptian,
as the rest of the app); `en` is typed against it, so a missing key is a
compile error. **Both locales ship together** (repo rule, ADR-061). The
status keys are the README's; the rest are new names.

| Key | ar | en |
| :--- | :--- | :--- |
| `ai.status.understanding` | بنفهم طلبك… | Understanding your request… |
| `ai.status.retrievingContext` | بنحدد مكانك… | Checking your location… |
| `ai.status.planning` | بنرتّب البحث… | Planning the search… |
| `ai.status.searching` | بندوّر على أماكن قريبة… | Searching nearby places… |
| `ai.status.comparing` | بنقارن النتائج… | Comparing results… |
| `ai.status.responding` | بنجهّز الترشيحات… | Preparing recommendations… |
| `ai.title` | اسأل حوالَيك | Ask Hawaleak |
| `ai.composer.placeholder` | اكتب اللي محتاجه… | Say what you need… |
| `ai.composer.send` | إرسال | Send |
| `ai.composer.stop` | إيقاف | Stop |
| `ai.entry.ask` | اسأل حوالَيك | Ask Hawaleak |
| `ai.entry.noResults` | مش لاقي اللي بتدوّر عليه؟ اسأل حوالَيك | Can't find it? Ask Hawaleak |
| `ai.signIn.reason` | سجّل دخولك عشان تستخدم المساعد | Sign in to use the assistant |
| `ai.history.title` | محادثاتي | My conversations |
| `ai.history.empty` | لسه معندكش محادثات | No conversations yet |
| `ai.history.rename` | تغيير الاسم | Rename |
| `ai.history.archive` | أرشفة | Archive |
| `ai.history.delete` | حذف | Delete |
| `ai.history.deleteAll` | حذف كل المحادثات | Delete all conversations |
| `ai.history.deleteConfirm` | هتتحذف المحادثة نهائيًا. | This conversation will be deleted for good. |
| `ai.history.privacyNote` | المحادثات مرتبطة بحسابك وبتفضل محفوظة لحد ما تحذفها. | Conversations are linked to your account and kept until you delete them. |
| `ai.connection.reconnecting` | بنعيد الاتصال… | Reconnecting… |
| `ai.connection.lost` | الاتصال اتقطع | The connection was lost |
| `ai.retry` | حاول تاني | Try again |
| `ai.results.heading.nearby` | قريب منك | Near you |
| `ai.results.heading.inArea` | في المنطقة | In the area |
| `ai.distance.about` | حوالي {km} كم (خط مستقيم) | About {km} km (straight line) |
| `ai.open.now` | مفتوح دلوقتي | Open now |
| `ai.open.closed` | مقفول دلوقتي | Closed now |
| `ai.match.name` | الاسم | Name match |
| `ai.match.category` | النوع | Category match |
| `ai.match.offering` | بيقدّم | Listed offering |
| `ai.match.district` | الحي | Same district |
| `ai.confidence.high` | مناسب لطلبك | Good match |
| `ai.confidence.medium` | ممكن يكون عندهم | May have it |
| `ai.confidence.low` | احتمال، مكان عام | Possible, a general shop |
| `ai.availability.unknown` | مش مؤكد إنه متوفر. كلّمهم قبل ما تروح. | Not confirmed. Call before you go. |
| `ai.availability.business_reported` | المكان بلّغ إنه متوفر | The business reported it is available |
| `ai.availability.outdated` | المعلومة قديمة. اتأكد قبل ما تروح. | This may be out of date. Check before you go. |
| `ai.availability.verified` | اتأكدنا إنه متوفر | Hawaleak checked that it is available |
| `ai.action.open_place` | افتح المكان | Open place |
| `ai.action.directions` | الاتجاهات | Directions |
| `ai.action.call` | اتصال | Call |
| `ai.action.whatsapp` | واتساب | WhatsApp |
| `ai.action.save_place` | حفظ | Save |
| `ai.clarify.whereAreYou` | إنت فين؟ | Where are you? |
| `ai.clarify.whichNeed` | تقصد إيه بالظبط؟ | What exactly do you need? |
| `ai.clarify.confirmArea` | موقعك مش دقيق. اختار منطقتك. | Your location isn't precise. Confirm your area. |
| `ai.clarify.useMyLocation` | استخدم موقعي | Use my location |
| `ai.clarify.chooseArea` | اختار منطقة | Choose an area |
| `ai.clarify.openSettings` | افتح الإعدادات | Open settings |
| `ai.notice.medicineUnknown` | حوالَيك مش بيعرف لو الدوا متوفر. دي صيدليات قريبة، كلّمهم الأول. | Hawaleak can't tell if a medicine is in stock. These are nearby pharmacies. Call first. |
| `ai.notice.availabilityUnknown` | مش بنعرف التوفر. كلّم المكان قبل ما تروح. | We can't tell what's in stock. Call the place before you go. |
| `ai.notice.partialResults` | دي نتايج جزئية. | These are partial results. |
| `ai.notice.resultsOutsideArea` | بعض النتائج برّه منطقتك. | Some results are outside your area. |
| `ai.notice.categoryNotAvailable` | مفيش نوع مكان مطابق لطلبك عندنا. دي أماكن عامة ممكن يكون عندها. | We have no place type that matches this. These are general shops that might have it. |
| `ai.notice.locationApproximate` | موقعك تقريبي، فالمسافات تقريبية. | Your location is approximate, so distances are too. |
| `ai.notice.nothingFound` | ملقيناش حاجة في النطاق ده. | We found nothing in this range. |
| `ai.notice.radiusWidened` | وسّعنا البحث لحد {radiusKm} كم. | We widened the search to {radiusKm} km. |
| `ai.notice.hoursUnknown` | مواعيد الشغل مش معروفة لبعض الأماكن. | Opening hours are unknown for some places. |
| `ai.part.unsupported` | حدّث التطبيق عشان تشوف الجزء ده. | Update the app to see this part. |
| `ai.empty.firstUse` | اسأل عن أي حاجة محتاجها حواليك. | Ask for anything you need nearby. |
| `ai.empty.noResults` | ملقيناش نتايج لحد {radiusKm} كم. جرّب كلمة تانية أو منطقة تانية. | No results within {radiusKm} km. Try another word or area. |
| `ai.error.generic` | حصلت مشكلة. جرّب تاني. | Something went wrong. Try again. |
| `ai.error.offline` | مفيش اتصال بالإنترنت. | You're offline. |
| `ai.error.unavailable` | المساعد مش متاح دلوقتي. باقي التطبيق شغّال عادي. | The assistant isn't available now. The rest of the app works. |
| `ai.error.notAllowed` | الحساب ده مش مسموح له يستخدم المساعد. | This account can't use the assistant. |
| `ai.error.conversationGone` | المحادثة دي مش موجودة. | This conversation no longer exists. |
| `ai.error.runActive` | لسه بنرد على رسالتك اللي فاتت. | Still answering your last message. |
| `ai.error.tooManyRuns` | عندك طلبات كتير شغّالة. استنى شوية. | Too many requests at once. Wait a moment. |
| `ai.error.rateLimited` | بعتّ رسايل كتير. استنى شوية. | You sent too many messages. Wait a moment. |
| `ai.error.dailyLimit` | وصلت للحد اليومي. جرّب بكرة. | You reached today's limit. Try tomorrow. |
| `ai.error.locationInvalid` | مقدرناش نستخدم موقعك. اختار منطقة. | We couldn't use your location. Choose an area. |
| `ai.error.cancelled` | اتوقف الطلب. | Stopped. |
| `ai.error.tooSlow` | الطلب خد وقت طويل. جرّب تاني. | That took too long. Try again. |
| `ai.error.tooComplex` | الطلب معقّد شوية. جرّب تبسّطه. | That was too complex. Try a simpler request. |
| `ai.error.limitReached` | وصل الطلب للحد المسموح. | This request reached its limit. |
| `ai.error.providerDown` | المساعد مشغول دلوقتي. جرّب بعد شوية. | The assistant is busy. Try again soon. |
| `ai.error.searchDown` | مقدرناش نوصل للبحث دلوقتي. | We couldn't reach search right now. |
| `ai.error.interrupted` | الطلب اتقطع. ابعته تاني. | The request was interrupted. Send it again. |

Arabic copy is a draft for the founder's review; the `ai.notice.medicine…`
wording must match [ADR-040](../../decisions/ADR-040.md) and
[ADR-059](../../decisions/ADR-059.md) (no claim about stock). Key `ai.title`
and the product name wording are **[OPEN]** (the assistant's name is not
decided).

## 20. Accessibility and RTL [PROPOSED]

- **RTL first.** The app is RTL by default. Use logical styles (`start`/`end`, `marginStart`), not `left`/`right`; ADR-061 P3b already removed physical direction styles in the Business app, and the consumer app follows the same rule for new files. Map controls and the stop button keep their position by logic, not by hard-coded side.
- **Mixed text.** Place names in Latin script inside Arabic sentences are wrapped so the bidi order stays correct (isolate with the Unicode isolation marks the app already uses for names, if any; else a small helper in `lib/format.ts` [OPEN]).
- **Screen readers.** Each card is one accessible element with a label that reads name, category, distance, open status and the availability line. Status line changes are announced politely (`accessibilityLiveRegion="polite"`), not on every delta. Streaming text is **not** announced token by token; it is announced once when the part is final.
- **Touch targets** are at least 44 pt. Stop, call, WhatsApp, directions, save have text labels, not icons alone.
- **Dynamic type.** Layout holds at the largest font size; cards grow, nothing clips.
- **Colour** is status only: open green, closed grey, never red for closed ([docs/design/README.md](../../design/README.md)). Confidence and availability do not rely on colour alone.
- **Reduce motion:** no animated layout changes; no typing animation beyond the real streamed text.
- **Map fallback:** the list is the accessible equivalent of the map and is always reachable (`fallbackToList`, and a "list" toggle).

## 21. Tests [PROPOSED]

jest-expo and `@testing-library/react-native`, like the rest of the app.
Tests mock `@/lib/api` and use a **fake `AiStreamClient`** (scripted events),
so no network is involved.

| Area | Tests |
| :--- | :--- |
| Reducer (pure, `lib/ai/__tests__/reducer.test.ts`) | Duplicate seq is ignored. A seq gap sets `needsResume`. Delta ordinals. Upsert replaces and is idempotent. `remove_part`. Terminal states for `completed`, `failed`, `cancelled`, `interrupted`. Unknown event type advances `lastSeq`. A live run and the same parts through `workspaceFromHistory` give equal `parts` and `order` |
| `deriveLayout` | One test per row of the [§ 10 table](#10-workspace-layout-modes-proposed), and the hint never forces a mode without its parts |
| `selectEffectiveLayout` | Map without Mapbox falls back to results. Selection gives detail. Override is validated |
| SSE parser | Chunks split mid-line and mid-UTF-8-character. CRLF. Comments. Multi-line `data:`. `retry:` |
| `decodeEvent` | Valid envelope per type. Bad JSON. Unknown type. Missing `seq` |
| Registry | Every v1 `(type, version)` resolves. An unknown version resolves to the fallback and the screen still renders the sibling `text` part |
| Stream client (with a fake transport) | Open then terminal. Early close then resume with `afterSeq`. Idle timeout at 40 s (fake timers). 410 triggers recovery. 401 does not retry the POST |
| Token | `ensureFreshAccessToken` refreshes under 30 s left and uses the single-flight refresher |
| Components | `PlaceResults` shows "about N km (straight line)", hides null distance, **never** shows an availability line that reads as confirmed for `unknown`. `ActionBar` hides `call` with no phone and refuses a `placeId` not in the cards. `AiMap` falls back to the list without Mapbox. `ClarificationCard` offers both location buttons |
| Location | No permission prompt on screen mount. Denied gives the area button only. A fix older than 5 min is refreshed |
| AppState | Background closes the stream and does not call cancel. Foreground resumes with `lastSeq` |
| i18n | Both locales have every key in this document; the existing i18n type check covers it |
| Gate | Flag off hides entries. Signed out shows the prompt. Flag loading is off |
| Theme | Existing tests forbid colour literals and raw typography; new files must pass them |

Acceptance criteria for these are in
[testing-and-evaluation.md](./testing-and-evaluation.md).

## 22. Open items

| Item | Status |
| :--- | :--- |
| Stream transport library (`expo/fetch` or SSE library) | [OPEN] README question 5; Hermes `TextDecoder` check in the Phase 5 spike |
| Consumer sign-in route for the prompt | [OPEN] README question 1 |
| Entry-point wording of README vs ADR-074 | [OPEN] this document follows ADR-074 |
| Context field (`placeId`) on the send route | [OPEN] with [nestjs-api-specification.md](./nestjs-api-specification.md) |
| Assistant's product name and Arabic copy review | [OPEN] founder |
| `PlacesMap` prop narrowing | [CHANGE] in the `AiMap` UI task |
| `ensureFreshAccessToken` export | [CHANGE] in `src/lib/api.ts` |
| README layout row | Updated to the layered layout in [§ 2](#2-folder-layout-decision-proposed) (2026-12-16) |
| Approval screen and product results | [FUTURE] |

## 20. As built in Phase 5 [EXISTING] (2026-12-17)

Branch `feat/ai-phase5-mobile`. Sign-in decision: phone + password reuse (README open question 1).

| Spec said | Built | Why |
| :--- | :--- | :--- |
| `/ai` is history, `/ai/[conversationId]` the workspace, `/ai/new` new | `/ai` stays the workspace (`?q=` starts a conversation, `?c=` opens one, `?sample=1` dev sample data), `/ai/history` is the list, `/ai/sign-in` the sheet | The prototype route already existed; fewer route files |
| Files `streamClient.ts`, `sseParser.ts`, `decode.ts`, `api.ts`, `errors.ts`, `locationContext.ts` | Same names in `src/lib/ai/`, plus `backend.ts` (live), `sampleBackend.ts` (scripted client), `history.ts` (`workspaceFromHistory`, `settleFromRun`), `traceLabels.ts`, `ids.ts` | The store depends on one `AiBackend` interface; tests and the dev toggle swap it |
| `expo/fetch` or an SSE library | `expo/fetch` (streams `response.body`; Expo's `TextDecoder` polyfill decodes). No new dependency | Founder decision |
| Idle 40 s | 45 s (task decision; the API relay's own watchdog is 45 s) | |
| `SseTransport` abstraction | Not built: `StreamFetch` is the seam, tests inject a fake | One transport only |
| `useAiRun`, `useAiConversation`, `useAiLocation` hooks | The store holds send, cancel, retry, resume, recover; `useAiConversations` (TanStack, list + deletes) and `useAiAccess` (flag + entry) are hooks | The store already owns the run |
| Client gap detection by the reducer (`needsResume`) | The stream client drops duplicates and re-attaches by cursor on any gap, so the reducer never sees one | Resume can never duplicate a card |
| Trace labels from the event | The real events carry only safe fields. `traceLabels.ts` derives `ai.trace.*` keys from phase, tool name, `ok` and `resultCount`; the radar needs a radius, which the wire has no field for, so it does not show on real runs | Keeps the reducer unchanged and the wire contract |
| Location: agent asks, `useAiLocation` | Send resolves: granted permission and a fix, else the chosen area; with neither, the words are held and a gate card offers "use my location", "choose an area", "continue without a location". The app never asks for permission on send | Founder: picker when denied, `none` only on skip |
| "Use my location" / "pick area" answers | Re-send the user's original text with the new location (not the label) | The agent reads one message at a time |
| Entry points open `/login` | Sign-in sheet `/ai/sign-in` (sign-up and sign-in tabs, `signUpOwner`/`signInOwner`) | Open question 1 decided |
| Flag | `GET /health` `ai: true`, query `['config','ai']`, in dev and production. `AI_PREVIEW` removed | |
| Background | Stream closed after 5 s in the background, re-attached from `lastSeq` on foreground; screen leave closes, never cancels | |
| `ensureFreshAccessToken` | Added to `lib/api.ts` (single-flight refresher), plus a forced refresh after a 401 on the stream | |

Conversational answers (2026-12-17): a text part may carry `suggestions` (up to 3). `AiMessage` renders them as `AiChip`s under the text, tappable on the latest message, and a tap sends that text as a new user message. When the trace has only the `understanding` step (a conversational run) no trace chip is shown. `aiKey` never renders a raw `{param}`: when a param is missing it uses the `<key>Plain` variant (`notice.nothingFoundPlain`, `notice.radiusWidenedPlain`, `empty.noResultsPlain`), else drops the placeholder; a test renders every `ai.*` string with empty params in both languages. A clarification now arrives as one `clarification` part with no text part before it.

Trace and counts (after the first simulator run): rows with the same step are one row (a search that runs in rounds is one "searching" row showing its highest count; a repeated phase is not added again), so the chip counts distinct rows. Counts in `ai.*` use the `@hawaleak/i18n` plural entries (`trace.done.found`, `trace.chip`; Arabic one/two/few/many). The trace-only sample strings `trace.checked` and `trace.filterOpen` still take two plain numbers. The map fallback names its cause (no Mapbox token) in development only.

Not built: rename and archive in the history list (API calls exist in `lib/ai/api.ts`), older-message paging in a long conversation, a profile-tab entry for history (it is reachable from the workspace header), the radar for real runs, `comparison` and `product_cards` renderers (not emitted in v1), `approval.required`. History wording (`ai.history.linked`) still needs the founder's privacy review.

## 21. As built in Phase 6 [EXISTING] (2026-12-17)

Branch `feat/ai-phase6-actions`. All client-side; the agent never runs an action; no server write and no contract change.

| Area | Built |
| :--- | :--- |
| Validation | `src/lib/ai/actions.ts` `validProposals(cards, proposals)` is the one gate. `AiMessage` passes the cards of its own message only, so a proposal for an unknown place or a place from an older message is never rendered. It also drops unknown actions, duplicates (same place and action), and `call`/`whatsapp` on a card with no number. `AiActionBar` is no longer rendered (the file is unused). |
| Running | `runClientAction(item, place, ctx)` (moved out of the route). `open_place` pushes `/place/:id`; `directions` uses `openDirections`; `call` and `whatsapp` use `callPlace` and `whatsappPlace`; `save_place` toggles `useSavedStore` (device-local; tap again removes; the pill shows "saved"). The first save on a device (no saved places yet) shows the toast `ai.action.savedNote`. `AiMessage` hands `onAction(item, place)` the card of the same message, so an older message's action works and is not checked against the latest answer. |
| Usage events (ADR-049) | The same helpers as a place screen record `CALL`, `WHATSAPP`, `DIRECTIONS` (once the link opened). `UsageEventInput` has no source field, so there is no "from AI" marker; adding one needs a backend and contract change and was not done. Save and open_place record nothing, as on the place screen. |
| Filters | `src/lib/ai/filters.ts` (pure) and `AiResultFilters`: open now, within 1 km, within 3 km (tap again for all; cards with no distance are out of a distance limit), and one category chip per category present (shown when there are 2 or more). Shown on the latest settled message with 2 or more cards. State is local to `AiResultsView` and persists nowhere. The list, the map pins and the map fallback follow the filtered cards; a filter with no match shows `ai.filter.empty` and a "clear filters" chip. No new run. |
| Strings | `ai.action.saved`, `ai.action.savedNote`, `ai.filter.*` in ar and en. Chips use `AiChip` (selected state, haptics) and the card pills' existing motion; the empty state fades in only when Reduce Motion is off. |
| Tests | `lib/ai/__tests__/actions.test.ts`, `filters.test.ts`, `components/ai/__tests__/AiActions.test.tsx`. |

Not done: a real-device check of the five actions; a "from AI" usage marker (needs a contract change); the approval framework (still [FUTURE]).
