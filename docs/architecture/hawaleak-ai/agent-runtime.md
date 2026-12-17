# Agent runtime (F) and provider abstraction (L)

Status: **[PROPOSED]**, specification 2026-12-16. Sections 5, 6 and 9 are built in Phase 2 (limits, retries, cancellation, providers, router, fake provider; deviations in [fastapi-service-specification.md § 0.1](./fastapi-service-specification.md)). The Hawaleak-specific loop (intent, expansion, ranking, medicine rule) is Phase 3.
Run states, phases, limits, env vars, events and error codes are in the
[README canonical core](./README.md) and are not redefined here. The module
layout is in [fastapi-service-specification.md](./fastapi-service-specification.md).
Tool inputs and outputs are in [tool-contracts.md](./tool-contracts.md).
Ranking inputs, confidence and availability wording are in
[location-and-search.md](./location-and-search.md).

Any number in this file that is not a README limit is a **proposed
default**, to be tuned against the Arabic evaluation set in
[testing-and-evaluation.md](./testing-and-evaluation.md). No number here is
a measurement.

## 1. Principles [PROPOSED]

1. **Bounded autonomy** (ADR-068). The model chooses among a fixed set of
   read-only tools. Code decides the limits, the order of expansion, the
   ranking and when to stop.
2. **Code first, model second.** Anything that can be a deterministic rule
   (scoring, ranking, expansion order, stop test) is a rule. The model is
   used for what rules can't do: reading Arabic intent, proposing phrasings,
   judging an unclear match, and writing short text.
3. **Tool results are the only source of places.** A place, hour, distance
   or open status in an answer must come from a `ToolResult` of this run.
   The response builder takes place data from results, never from model text.
4. **No chain of thought leaves the service.** Users see status keys.
   Provider reasoning content, if any, is dropped in the adapter and never
   stored or streamed.
5. **A run always ends.** Every loop is bounded by iterations, tool calls,
   tokens, cost and a wall-clock deadline. Every exit goes through the
   same `finish()` path, which persists and emits one terminal event.

## 2. Phases and states [PROPOSED]

Run states and the six phases (`understanding`, `retrieving_context`,
`planning`, `executing_tools`, `evaluating`, `responding`) are fixed by the
README ([run states](./README.md#run-states), [phases](./README.md#agent-phases-shown-to-the-user-as-status-only-never-as-reasoning)).
This file adds no state and no phase. The loop moves through the phases like
this:

```mermaid
flowchart TD
  A["understanding<br/>extract intent"] --> B["retrieving_context<br/>history and location"]
  B --> C{"Need a question first"}
  C -->|"yes"| Q["responding<br/>clarification part"]
  C -->|"no"| D["planning<br/>choose tool calls"]
  D --> E["executing_tools<br/>parallel, bounded"]
  E --> F["evaluating<br/>score results"]
  F --> G{"Stop test"}
  G -->|"enough"| R["responding<br/>rank and build parts"]
  G -->|"limit reached"| R
  G -->|"more to try"| H["expansion policy<br/>radius, category, phrasing"]
  H --> D2["planning<br/>next iteration"]
  D2 --> E
  R --> Z["finish<br/>persist and emit terminal event"]
  Q --> Z
```

An iteration is one pass through planning, executing and evaluating.
`AI_MAX_PLANNING_ITERATIONS` (5) bounds the passes.

## 3. The loop [PROPOSED]

### 3.1 Data models

```python
# app/agents/models.py
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

NeedKind = Literal["product", "service", "place", "medicine", "other"]
Urgency = Literal["none", "open_now"]
Dialect = Literal["egyptian", "msa", "english", "mixed", "unknown"]


class NeedItem(BaseModel):
    """One thing the user wants. 'paper and a pen' is two items."""
    model_config = ConfigDict(frozen=True)

    id: str                                   # n1, n2, ...
    text_original: str = Field(max_length=60) # as the user wrote it
    text_normalised: str = Field(max_length=60)
    kind: NeedKind
    category_hints: list[str] = Field(default_factory=list, max_length=4)
        # slugs. Validated against the categories.list result of this run.
        # A slug not in that list is dropped, never searched.


class LocationNeed(BaseModel):
    model_config = ConfigDict(frozen=True)

    kind: Literal["near_me", "named_area", "none"]
    area_text: str | None = None              # "فاقوس" if the user named an area


class IntentFrame(BaseModel):
    model_config = ConfigDict(frozen=True)

    needs: list[NeedItem] = Field(min_length=1, max_length=4)
    location: LocationNeed
    language: Literal["ar", "en"]
    dialect: Dialect
    urgency: Urgency
    ambiguity: Literal["none", "low", "high"]
    clarifying_question_key: str | None = None
        # an i18n key from a fixed list, never free text
```

`IntentFrame` is produced by a **structured-output** call to the small model
tier. It contains no reasoning field. `clarifying_question_key` can only be
one of the keys the service defines (for example `ai.clarify.whichNeed`,
`ai.clarify.whereAreYou`). The keys and their two translations go in
`@hawaleak/i18n` ([README rules](./README.md#decisions-this-spec-stands-on)).

```python
class PlanStep(BaseModel):
    model_config = ConfigDict(frozen=True)

    step_id: str
    need_id: str | None                       # which need this serves
    call: ToolCall                            # from contracts/tools.py
    purpose: Literal[
        "bootstrap", "primary_search", "category_search",
        "radius_expansion", "rephrase", "details",
    ]


class Plan(BaseModel):
    model_config = ConfigDict(frozen=True)

    iteration: int
    steps: list[PlanStep] = Field(max_length=6)   # all independent
```

All steps in one `Plan` are independent. A step that needs another's
output goes in the next iteration.

```python
class Candidate(BaseModel):
    """One place seen in this run, merged across tool results."""
    place_id: str
    name: str                                 # as returned by the tool
    name_ar: str | None
    distance_km: float | None                 # from NestJS only
    open_now: bool | None
    closes_at: str | None
    opens_at: str | None
    match: Literal["name", "category", "offering", "district"] | None
    matched_needs: list[str]                  # need ids
    evidence: int                             # evidence class, see 3.6
    source_rank: int                          # position in the first result that had it
    judged: Literal["likely", "unlikely", "unknown"] | None = None


class AgentState(BaseModel):
    """Mutable run state. Held in memory, summarised into ai.conversation_context."""
    iteration: int = 0
    radius_km: float = 1.0
    categories_tried: list[str] = Field(default_factory=list)
    phrasings_tried: dict[str, list[str]] = Field(default_factory=dict)  # need_id to q's
    candidates: dict[str, Candidate] = Field(default_factory=dict)
    clarifications_asked: int = 0
    tool_calls_used: int = 0
    notes: list[str] = Field(default_factory=list)  # i18n notice keys to show
```

### 3.2 Phase by phase

| Step | Phase (status key) | What happens | Model call | Output |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `understanding` (`ai.status.understanding`) | Extract the intent frame from the user message and the last turns | small tier, structured | `IntentFrame` |
| 2 | `retrieving_context` (`ai.status.retrievingContext`) | Load the location context from the request or from `ai.conversation_context`. Load the category list. Resolve the area | none | `LocationContext`, category slugs |
| 3 | (gate) | Clarification gate, section 4.4 | none | stop with a `clarification` part, or continue |
| 4 | `planning` (`ai.status.planning`) | Iteration 1: model proposes the first plan. Later iterations: `ExpansionPolicy` proposes the next moves, and the model may add phrasings | large or small tier, structured (iteration 1 and rephrasing only) | `Plan` |
| 5 | `executing_tools` (`ai.status.searching`) | Policy check, then parallel execution | none | `list[ToolResult]` |
| 6 | `evaluating` (`ai.status.comparing`) | Merge results into candidates, score, run the stop test | small tier, only if the judge is needed | updated `AgentState` |
| 7 | `responding` (`ai.status.responding`) | Rank, build parts, apply the medicine rule, write the short text | large tier, streamed, or a template | parts, `message.delta` |

Step 2 is almost free. The category list and the area list change rarely, so
the `categories.list` result is cached in process for 10 minutes
(proposed). `areas.resolve` is called once per run only when the request
has coordinates but no area slug.

### 3.3 Planning

- The planner is given: the `IntentFrame`, the category slugs and names
  (from `categories.list`), the location summary (area slug, whether
  coordinates exist, accuracy class), the tool specs (name, description,
  input schema), what was tried (`AgentState`), and the remaining budget.
- It returns a `Plan` by structured output. Each `PlanStep.call` is checked
  against the tool's input model. A step with an unknown tool, an unknown
  category slug, a radius over the tool's limit or a `q` over 60 characters
  is dropped and logged. If nothing is left, the `ExpansionPolicy`'s
  deterministic move is used.
- The model never writes coordinates. `lat`, `lng` and `area` are filled in
  from the `LocationContext` by code, after the plan is returned. A model
  that puts coordinates in an argument gets them overwritten.
- Planning stops at `AI_MAX_PLANNING_ITERATIONS`.

### 3.4 Tool selection (what each tool is for)

Only these v1 tools exist ([README](./README.md#internal-tool-routes-nestjs-fastapi-facing-only)).
`catalog.search` is [FUTURE].

| Tool | Use it when | Fields the agent may set |
| :--- | :--- | :--- |
| `categories.list` | Every run, once, at context time (cached) | none |
| `areas.resolve` | Coordinates but no area slug, or a named area to resolve | `lat`, `lng` |
| `places.search` | A named thing or phrase inside one area. Wraps `browse` | `q` (max 60), `category` (slug), `area` (slug), `lat` and `lng` together, `openNow` |
| `places.nearby` | A category or kind of place around a point, with a radius. Best for radius expansion | `lat`, `lng`, `radiusKm` (0.1 to 50), `limit` (1 to 50), `category` |
| `places.details` | Hours, phone, WhatsApp, address for 1 to 10 ids, to fill cards or confirm open status | `ids` |

The full schemas are in [tool-contracts.md](./tool-contracts.md). The agent
does not use a field that is not in those schemas. In particular:
`places.nearby` has **no `q` and no `openNow`**, and `places.search` takes a
distance only when `lat` and `lng` are sent and the point is near the area.
Open status comes back on each item (`openNow`, `closesAt`, `opensAt`).

### 3.5 Parallel execution

```python
# app/agents/runtime.py (core of one execution step)
import asyncio

async def execute_plan(
    ctx: RunContext, plan: Plan, executor: ToolExecutor, policy: PolicyEngine,
    state: AgentState,
) -> list[ToolResult]:
    gate = asyncio.Semaphore(ctx.budget.max_parallel_tools)   # AI_MAX_PARALLEL_TOOLS
    results: dict[str, ToolResult] = {}

    async def one(step: PlanStep) -> None:
        decision = policy.check_tool_call(ctx, state, step.call)
        if not decision.allowed:
            results[step.step_id] = denied_result(step.call, decision.reason)
            return
        async with gate:
            await ctx.cancel.raise_if_cancelled()
            results[step.step_id] = await executor.execute(ctx, step.call)

    async with asyncio.TaskGroup() as tg:
        for step in plan.steps:
            tg.create_task(one(step))
    return [results[s.step_id] for s in plan.steps]
```

Rules:

- `ToolExecutor.execute()` **never raises** for tool failures. It returns a
  `ToolResult` with `ok=False`. Only `asyncio.CancelledError` passes
  through. Reason: a `TaskGroup` cancels its other tasks when one raises, and
  one failed search must not stop the others.
- The tool-call budget is reserved **before** the group starts (`n` steps
  reserved, refunded if denied). The run can't exceed `AI_MAX_TOOL_CALLS`
  by racing.
- The semaphore is per run. The service also limits the shared httpx pool
  (`max_connections` proposed at 40) so 20 runs times 4 tools can't open 80
  sockets.
- Results are returned in plan order, so the evaluation is deterministic
  for the same results.

### 3.6 Evaluation: deterministic first, model second

**Deterministic pass (always).** For every place in every successful result:

1. Merge by `place_id` into `Candidate`. Keep the best `evidence` and the
   smallest `source_rank`. Add the need id to `matched_needs`.
2. Assign the **evidence class** (lower is better):

   | Class | Meaning | How it is known |
   | :--- | :--- | :--- |
   | 0 | The place lists the thing | `match = offering` on a search for that need's text |
   | 1 | The place is named for it | `match = name` |
   | 2 | The place is of the right kind | The result came from a `category` filter that is in the need's `category_hints`, or `match = category` |
   | 3 | Nearby only | A `places.nearby` result with a category that is a fallback (not in `category_hints`), or `match = district` |

   For a need of kind `place` (for example "a pharmacy" or "a clinic"),
   class 2 is the best evidence there is and is treated as class 0.
3. A candidate is **relevant** when its class is 0, 1 or 2. Class 3 is
   **possible**, shown only if nothing relevant exists, and labelled as such.
4. Count: `relevant`, `relevant_open` (relevant and `open_now = true`),
   `unknown_hours` (relevant and `open_now = null`).

**Model pass (only when needed).** When all of these hold: there is a
product or service need, `relevant` is at most 2, and at least one
candidate has class 2 or 3, then one **small-tier structured call**
returns:

```python
class RelevanceVerdict(BaseModel):
    place_id: str
    verdict: Literal["likely", "unlikely", "unknown"]

class RelevanceJudgement(BaseModel):
    verdicts: list[RelevanceVerdict]
```

The prompt contains the need text and, for each candidate, only `name`,
the category name and the `offerings` text, inside a delimited data block
that the system prompt declares to be untrusted data, not instructions
([security-and-permissions.md](./security-and-permissions.md)). Constraints:

- It can only produce verdicts for `place_id`s already in `candidates`. An
  unknown id is dropped.
- `unlikely` moves a class-3 candidate out of the list. `likely` moves a
  class 3 to class 2. It can never produce class 0 or 1, and it can never
  change distance, hours or status.
- It runs at most once per run.

### 3.7 Replanning and expansion

When the stop test (section 4.5) says "more to try", `ExpansionPolicy`
picks **one** move for the next iteration by walking the table in
section 4.1 from the top. Code chooses the move. The model, if called, only
fills in details of that move (for example the phrasings). This keeps the
order testable.

### 3.8 Ranking (deterministic, in Python) [PROPOSED]

Ranking runs after the loop, on candidates, and **never uses the model**.
The goal is to honour NestJS relevance, and to deviate only where a rule
below says so.

NestJS order today (`places/browse.ts`): match tier (name, category,
offering, district), then open status, then distance if location was used,
else rating, then name. `places.nearby` returns by distance. The default
`rating` is 4.5 and is not a real review score, so **the agent never ranks
by rating**.

The sort key, ascending, is:

| Order | Key | Rule |
| :--- | :--- | :--- |
| 1 | `evidence` class | Lower first (3.6). **This is the one deliberate deviation from NestJS**: for kind `product` and `service`, an `offering` match (class 0) ranks above a `name` match (class 1), because for "paper and a pen" the place that lists it is stronger evidence than a place whose name only sounds related. For kind `place`, NestJS order of tiers is kept (name first) |
| 2 | Open status | `open_now = true`, then `null` (unknown hours), then `false`. If `urgency = open_now`, closed places are removed from the main list and counted in a notice instead |
| 3 | Distance band | `floor(distance_km / 0.5)` ascending (500 m bands, the ADR-051 founder answer). Candidates with no distance sort after those with one, within the same open status |
| 3a | Location verified | `location_status = VERIFIED` before others, when the tool output carries it ([tool-contracts.md](./tool-contracts.md)); skipped otherwise |
| 4 | `matched_needs` count | More needs matched first (a place that has both the paper and the pen beats two that have one each). Evaluated only when the user has 2 or more needs |
| 5 | `source_rank` | NestJS's own position, as a stable final tie-break |
| 6 | `place_id` | Last, so the output is deterministic |

Key 4 comes before key 2 in one case: when the user has two or more needs
and some candidate matches all of them, it is lifted above candidates that
match one, **if it is open or has unknown hours**. This is the second
deviation. It is written as a pre-sort step so it is visible in tests, not
hidden in the key.

Output size: the first `max_cards = 5` candidates become a `place_cards`
part. The rest are not shown. The model may only reword text. It cannot
reorder, add or remove cards. The confidence label per card comes from
[location-and-search.md](./location-and-search.md). Today every availability
is `unknown`, so no card says a thing is "available".

### 3.9 Structured response

The `ResponseBuilder` creates the parts from `Candidate`s and the state:

| Part type | When |
| :--- | :--- |
| `text` | Always. A short intro, then at most one sentence per notable point. Written by the large tier, streamed, or from a template if budgets are tight or the provider is down |
| `place_cards` | One part, up to 5 cards, ranked |
| `map` | One part with the same place ids. The app draws it. No coordinates come from the model |
| `action_proposal` | `open_place`, `directions`, `call`, `whatsapp` for the top place, from fields that exist (`phone`, `whatsapp`). Never `save_place` unless asked |
| `notice` | One per i18n notice key in `state.notes`: partial results, radius widened, hours unknown, medicine rule, nothing found |
| `clarification` | Only when step 3 stops the run for a question |
| `error` | Only with `run.failed` |

The model's text may contain place **names** only if they equal a name in
the cards. A post-check compares every name-like token sequence in the text
against the card names. A mismatch makes the service throw the text away and
use the template. This is a cheap guard against an invented place. It is
not a proof, and the text is never the source of data for the app: the app
draws cards from parts, not from the text.

Product and price words: the builder does not state a price, a stock level
or "available". `unknown` availability is never worded as available.

## 4. Decision rules [PROPOSED]

### 4.1 Expansion order: which move next

`ExpansionPolicy` walks these rows in order and takes the first that fits.
One move per iteration. "Few" means `relevant_open < 3` (rule S1).

| # | Situation | Move | Notes |
| :--- | :--- | :--- | :--- |
| E1 | First iteration | The planned searches: `places.search` per need with `q`, plus `places.nearby` per category hint at the first radius (1 km) | Not an expansion |
| E2 | Few results, and a hinted or related category has not been tried | **Try another category**: next slug from `category_hints`, then from the `categories.list` slugs the planner marks related | A slug must exist in `categories.list` |
| E3 | Few results, no category left, radius below the ladder end | **Expand radius**: next rung of 1, 3, 7, 15 km | See 4.2 |
| E4 | Few results at radius 3 km or more, and a need has fewer than 3 phrasings tried | **Try another phrasing** for that need | See 4.3 |
| E5 | Zero results of any kind, ladder done | Stop with "nothing found" | Rule S3 |

Why category before radius: a nearby place of another suitable kind (a
supermarket for a pen) is a better answer than a faraway place of the first
kind. Why radius before phrasing: the search is lexical, normalisation is
already done by NestJS, and most misses are about distance or kind. A
different phrasing is cheaper to try *after* the coverage is wide. The
evaluation set decides whether this order stays ([testing-and-evaluation.md](./testing-and-evaluation.md)).

### 4.2 Radius ladder

| Rung | `radiusKm` | Condition to take it |
| :--- | :--- | :--- |
| R1 | 1 | First search |
| R2 | 3 | Few at R1 |
| R3 | 7 | Few at R2 |
| R4 | 15 | Few at R3, and the user's need is not `open_now`-urgent with a closer closed option |

- The ladder is capped at the tool's maximum (50) and never goes past R4 in
  v1. 50 km is not "near me".
- `places.search` is bounded by one area and gives a distance only inside
  the area plus a 5 km margin. So radius expansion is done with
  `places.nearby`. `places.search` is used for its text match, not for radius.
- When the point is outside the pilot area, the first call is
  `areas.resolve`. If it returns no area, the agent says so in a `notice`
  and does not search elsewhere.
- Each new rung adds a `notice` key (`ai.notice.radiusWidened`) with the km
  value in its parameters. The client translates it.

### 4.3 Phrasing

NestJS already normalises Arabic (`places/search.ts`: letter forms and
trigram matching for words of 4 or more characters), so the agent does not
repeat that work. A phrasing variant is a **different word**, not a spelling:

| Variant type | Example for a need | Made by |
| :--- | :--- | :--- |
| Split a compound need | "ورق وقلم" into "ورق" and "قلم" | code, at intent time |
| Plural or singular | "ورق" and "أوراق" | model |
| Dialect to standard word | the Egyptian word to its standard word | model |
| Related shop word | "قرطاسية", "مكتبة" for stationery needs | model, validated against `categories.list` names and `offerings` text seen in results |
| English or transliterated | "pen", "A4" | model |

Limits: at most 3 variants per need, each at most 60 characters, never a
repeat of a tried `q`. The planner returns them as structured output.

### 4.4 Ask a clarifying question

At most **one** clarification per run, and the run **ends** after it. The
answer arrives as the next user message. The message holds the `clarification`
part only: its question is the one question, never repeated by a `text` part.

| Condition | Question key | Part |
| :--- | :--- | :--- |
| `ambiguity = high`: the need is not a need (a greeting, a vague "something"), or two incompatible readings | `ai.clarify.whichNeed` | `clarification` with 0 to 4 options |
| No coordinates, no area slug, and the user named no area | `ai.clarify.whereAreYou` | `clarification` offering "use my location" and "pick an area" actions |
| Medicine need with no location | `ai.clarify.whereAreYou` | same |
| Location accuracy worse than a threshold (see [location-and-search.md](./location-and-search.md)) and `urgency = open_now` | `ai.clarify.confirmArea` | `clarification` |

It is **not** asked when:

- the need is clear and a location or area exists. The agent searches first.
- a clarification was already asked earlier in the conversation for the
  same need. It proceeds with its best reading and a notice.
- the only missing piece is a preference (brand, size). The agent shows
  results, then offers a follow-up.

### 4.5 Stop and present

| Rule | Condition | Result |
| :--- | :--- | :--- |
| S1 | `relevant_open >= 3` | Stop. Present |
| S2 | `relevant >= 5` and radius at R2 or more | Stop. Present, open first, closed ones marked with `opensAt` |
| S3 | Ladder done, no category or phrasing left | Stop. Present what exists, or a "nothing found" notice with an offer to widen the area |
| S4 | A budget or deadline limit (section 5) | Stop. Present partial results with a notice |
| S5 | `AI_MAX_PLANNING_ITERATIONS` reached | Same as S4 |
| S6 | Cancel requested | Stop at the next check, no answer |

For two or more needs, S1 is evaluated per need, and the run continues until
each need is satisfied or its own ladder is done, within the same limits.

### 4.6 Medicine rule [PROPOSED]

From ADR-074 answer 4, ADR-040 and ADR-059. Medicine is **never** said to
be available, sold or in stock.

1. **Detect.** The intent call labels a need `kind = medicine` (a drug name,
   a dose, "علاج", "دواء", a prescription). A small deterministic keyword
   list backs it up, so a model miss on a clear word still triggers the rule.
2. **Search.** The agent calls `places.nearby` and `places.search` with the
   **pharmacy category slug taken from `categories.list`**. It **does not**
   send the drug name as `q`. (This avoids a false "offering" match and avoids
   sending a health term through more places than needed.) If no pharmacy
   category slug exists in the list, the run stops with a `notice` and no
   search.
3. **Rank.** Evidence class 2 for every pharmacy. Order: open now first,
   then unknown hours, then closed, then distance. `urgency = open_now` is
   assumed true for medicine.
4. **Respond.** The parts are `place_cards` (pharmacies), `action_proposal`
   `call` and `whatsapp` where the place has them, and a `notice` with key
   `ai.notice.medicineUnknown`: Hawaleak can't tell whether the medicine is
   there, so call first.
5. **Policy guard.** `PolicyEngine.check_response` rejects any text part
   that pairs a medicine need with availability words (available, in stock,
   موجود, متوفر, عندهم) and replaces it with the template. It also rejects a
   `product_cards` part for a medicine need. This is the last line of defence,
   independent of the model.
6. **No catalog.** Pharmacy catalog is refused in ADR-059. `catalog.search` is
   never called for a medicine need, even after it ships.

### 4.7 Worked decision: no location

User says "فين أقرب صيدلية" with no coordinates and no area slug. Intent:
`kind=place`, `location=near_me`. Gate: no coordinates and no area, so the
run ends with a `clarification` part (`ai.clarify.whereAreYou`). The
client shows the two actions. Tapping "use my location" asks for permission
([location-and-search.md](./location-and-search.md)) and sends the user's
reply as a new message with the location attached.

## 5. Budgets and what happens at each limit [PROPOSED]

Limits are the README's. `RunBudget` is a mutable counter object held in
`RunContext`.

```python
# app/core/limits.py
from dataclasses import dataclass, field
import time

@dataclass
class Deadline:
    started_monotonic: float
    total_s: float

    def remaining_s(self) -> float:
        return max(0.0, self.total_s - (time.monotonic() - self.started_monotonic))

    def fraction_used(self) -> float:
        return 1.0 - self.remaining_s() / self.total_s


@dataclass
class RunBudget:
    max_iterations: int
    max_tool_calls: int
    max_parallel_tools: int
    max_input_tokens: int
    max_output_tokens: int
    max_cost_micros: int
    iterations: int = 0
    tool_calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    cost_micros: int = 0
    judge_used: bool = False
    # reserve / refund / record methods omitted
```

| Limit | Env var | Soft trigger (stop planning, go to respond) | Hard action | Run ends as |
| :--- | :--- | :--- | :--- | :--- |
| Iterations | `AI_MAX_PLANNING_ITERATIONS` | At the limit | No new plan | `completed` with partial notice, or `failed` (`iteration_limit`) if nothing to show |
| Tool calls | `AI_MAX_TOOL_CALLS` | When the next plan would exceed it, the plan is trimmed to fit | Further calls denied by policy | same, with `tool_limit` |
| Input tokens | `AI_MAX_INPUT_TOKENS` | Before each model call, estimated tokens plus used > 85%: trim context. Over 100% after trim: skip the call | Model calls stop. The template response is used | `completed` with partial notice, or `failed` (`token_budget`) |
| Output tokens | `AI_MAX_OUTPUT_TOKENS` | Each call's `max_output_tokens` is set to the remaining budget | Call is capped by the provider | same, with `token_budget` |
| Cost | `AI_MAX_RUN_COST_MICROS` | Before each call, `cost_micros + estimate(call)` over 100%: downgrade tier, then skip | Same as tokens | same, with `cost_budget` |
| Daily cost | `AI_MAX_USER_DAILY_COST_MICROS` | Checked at admission | 429 `AI_BUDGET_EXCEEDED` before the run starts. A run that crosses it midway is allowed to finish | n/a |
| Deadline | `AI_RUN_DEADLINE_S` | At 80% used: no new iteration, no new tool call except `places.details` already planned | At 100%: cancel running tools, respond with what exists | `completed` with partial notice, or `failed` (`deadline_exceeded`) |
| Active runs | `AI_MAX_ACTIVE_RUNS_PER_USER`, `AI_MAX_ACTIVE_RUNS` | At admission | 429 `AI_TOO_MANY_ACTIVE_RUNS` | n/a |

**The template response.** A run with results but no budget left for a
model call is still answered. The `ResponseBuilder` has a template path
that needs no model: the `place_cards`, `map` and `action_proposal` parts
plus `notice` keys. So a budget or provider failure usually degrades to
"here are the places, short text" and not to an error. `failed` is for
"nothing to show".

A `completed` run that ended on a limit carries the notice
`ai.notice.partialResults` and, in `agent_runs`, the `limit_hit` value
(`iterations`, `tool_calls`, `tokens`, `cost`, `deadline`). `limit_hit` is a column of
`ai.agent_runs` ([database-design.md](./database-design.md)).

## 6. Retries, timeouts, cancellation [PROPOSED]

### 6.1 Tool retries

- A tool call is retried only when its error is **retryable**:
  `timeout`, `unavailable`, `rate_limited`. Never for `invalid_arguments`,
  `denied`, `unauthorized`, `not_found` or `invalid_output`.
- All v1 tools are read-only, so a retry has no side effect and no
  idempotency key is needed. The write tools of the future must add one
  before they are allowed.
- At most `AI_TOOL_MAX_RETRIES` (2) retries, so up to 3 attempts.
- Backoff: full jitter, `sleep = uniform(0, min(1.0, 0.2 * 2**attempt))`
  seconds. If the response has `Retry-After`, wait that long, up to 2 s.
- A retry starts only if `remaining_deadline > tool_timeout + sleep`.
- Retries do not count against `AI_MAX_TOOL_CALLS` (one planned call is one
  call), but every attempt is a row in `ai.tool_executions`, with
  `attempt` set, so cost and load are visible.

### 6.2 Provider retries

- Retry once on timeout, 429 (honour `Retry-After` up to 2 s) and 5xx, with
  the same jitter. After one retry the router tries the fallback
  provider (section 9.4). Never retry on a 4xx that means the request is
  wrong.
- A **structured output** that fails validation gets **one repair attempt**:
  the same request plus the validation error text. After that the call
  fails with `invalid_output` and the caller uses its fallback (a
  deterministic plan, the template response).

### 6.3 Timeouts

| What | Value | Source |
| :--- | :--- | :--- |
| Tool call | per tool, 3 to 5 s | README Limits, tool registry |
| Model call, non-stream | 15 s, never more than the remaining deadline | proposed |
| Model call, stream | first token within 8 s, then 10 s without a delta | proposed |
| Run | `AI_RUN_DEADLINE_S` (40) | README Limits |

### 6.4 Cancellation

Two layers, so a cancel works without a lucky timing:

1. **Cooperative, in process.** `RunManager.cancel()` first sets the Redis
   key `ai:cancel:<runId>` (TTL 120 s), then calls `task.cancel()` if the
   task is in this process. The task raises `CancelledError` at its next
   `await`. The executor catches it, writes state `cancelled`, emits
   `run.failed` with reason `cancelled`, and re-raises.
2. **Between steps.** `ctx.cancel.raise_if_cancelled()` reads the Redis key
   before every tool call, before every model call and between iterations.
   This catches a cancel set from another process (future scale-out) and a
   cancel that arrived while the task was in a section that shields from
   `CancelledError`.

Rules: a cancel on a terminal run is 409 `AI_RUN_NOT_CANCELLABLE`. Tool
calls in flight when the cancel arrives are abandoned (the httpx call is
cancelled). Usage up to that point is still recorded. A cancelled run
keeps its assistant message with `status = partial` and only the parts that
were already committed (parts are committed before they are published, see
[streaming-protocol.md](./streaming-protocol.md)). A text part that was still
streaming is not committed, and the client drops its buffer. The run keeps
its `agent_runs` row and its tool executions for cost accounting.

### 6.5 Run idempotency

`Idempotency-Key` plus the user id maps to one run. Same key and body
returns the same run (no second run, no second charge). See
[fastapi-service-specification.md section 7.1](./fastapi-service-specification.md#71-idempotency-proposed).

### 6.6 Concurrency

| Mechanism | Where | Notes |
| :--- | :--- | :--- |
| Active runs per user | Redis `ai:active:<userId>`, `INCR` on admit, `DECR` on finish, TTL = deadline + 60 s | A crash can't leak a slot for more than the TTL. Limit `AI_MAX_ACTIVE_RUNS_PER_USER` |
| Active runs per conversation | DB query on `agent_runs` in state `queued` or `running` | `AI_RUN_ACTIVE` |
| Active runs per instance | In-process counter in `RunManager` | `AI_MAX_ACTIVE_RUNS` |
| Parallel tools per run | `asyncio.Semaphore(AI_MAX_PARALLEL_TOOLS)` | section 3.5 |
| Shared HTTP pool | httpx limits | section 3.5 |
| DB pool | SQLAlchemy `pool_size` | [database-design.md](./database-design.md) |

## 7. No reasoning exposure [PROPOSED]

- The only text the app sees during a run is: status keys in
  `agent.thinking`, `tool.started` and `tool.completed` (tool name and a
  status key, no arguments), and the final `message.delta` text.
- Prompts ask for structured output with no explanation field. If a
  provider returns reasoning or thinking blocks, the adapter discards them
  and still counts the tokens.
- `tool_call` and `tool_result` parts are stored with `visibility = 'internal'`
  and never sent ([README data](./README.md#data-the-ai-schema)).
- Logs carry ids, tool names, state, counts and latencies. They never carry
  prompts, model output or message text.

## 8. Worked trace on paper [PROPOSED]

A user is in a café in the pilot area. This is a paper walk-through. **The
places, slugs and distances below are placeholders written as `<...>` or
"Place A". They are not data and not measurements.**

**User message (Egyptian Arabic):** "وين ألاقي ورق وقلم قريب مني؟"
The app sent the coordinates from the device (foreground, accuracy good).
Run limits are the defaults.

| Step | Phase and status key shown | What the service does | Tool calls (fields used) | Counters |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `understanding` shows بنفهم طلبك… | Small model returns an `IntentFrame`: needs `n1` "ورق" and `n2` "قلم", kind `product`, category hints `<stationery-slug>` and `<bookshop-slug>` (kept only if the list has them), location `near_me`, dialect `egyptian`, urgency `none`, ambiguity `none` | none | iteration 0 |
| 2 | `retrieving_context` shows بنحدد مكانك… | Location context loaded from the request. Area slug missing, so it is resolved. Categories loaded (from cache or the tool) | `categories.list`, `areas.resolve` (`lat`, `lng`), run in parallel | tool calls 2 |
| 3 | gate | Coordinates exist. Ambiguity none. No question. | none | |
| 4 | `planning` shows بنرتّب البحث… | Iteration 1 plan: three independent steps | | iteration 1 |
| 5 | `executing_tools` shows بندوّر على أماكن قريبة… | Run 3 steps in parallel (limit 4) | `places.search` (`q`="ورق", `area`=`<area-slug>`, `lat`, `lng`, `openNow`=false). `places.search` (`q`="قلم", same). `places.nearby` (`lat`, `lng`, `radiusKm`=1, `limit`=20, `category`=`<stationery-slug>`) | tool calls 5 |
| 6 | `evaluating` shows بنقارن النتائج… | Merge. Suppose: Place A (`match=offering` for "قلم", 0.4 km, open), Place B (class 2 by category, 0.9 km, closed). `relevant=2`, `relevant_open=1`. Few. Stop test: S1 false, S2 false. More to try | none (the judge is not needed: two candidates, none of class 3) | |
| 7 | expansion | Row E2: another category. `<bookshop-slug>` is a hint and untried | | iteration 2 |
| 8 | `planning`, `executing_tools` | Plan: nearby at 1 km with `<bookshop-slug>`, and nearby at 1 km with `<supermarket-slug>` if that slug is in `categories.list` | `places.nearby` (`category`=`<bookshop-slug>`, `radiusKm`=1), `places.nearby` (`category`=`<supermarket-slug>`, `radiusKm`=1) | tool calls 7 |
| 9 | `evaluating` | Suppose Place C (class 2, open). Now `relevant=3`, `relevant_open=2`. Few still (needs 3 open) | | |
| 10 | expansion | Row E3: radius 1 to 3 km | | iteration 3 |
| 11 | `planning`, `executing_tools` | Plan: nearby at 3 km for `<stationery-slug>` and `<bookshop-slug>` | two `places.nearby` calls with `radiusKm`=3 | tool calls 9 |
| 12 | `evaluating` | Suppose two more places, one open. `relevant_open=3`. Rule S1 is true. **Stop.** | | |
| 13 | `responding` shows بنجهّز الترشيحات… | Rank (section 3.8). Pre-sort: no candidate matches both needs, so no lift. Key order: evidence, open, distance. Build `place_cards` (up to 5), `map`, `action_proposal` (`directions`, `call` for the top place if it has a phone), `notice` `ai.notice.radiusWidened` (3 km). Large model writes two short sentences. Name guard passes | `places.details` for the top 3 ids if hours are missing on the cards | tool calls 10 of 12 |
| 14 | finish | Persist message and parts, usage. Emit `run.completed` | | iterations 3 of 5 |

What the user saw: the six status lines in order, then the cards and map
filling in, then two sentences. No reasoning, no arguments, no raw tool
output. No card says the paper or pen is available, because availability
is `unknown` today ([README availability](./README.md#availability-states)).
The wording says "listed under" or "this kind of shop", not "has".

If the run had ended at deadline after step 9, the user would have had two
or three places with the `ai.notice.partialResults` notice. If step 5's
`places.search` had timed out, the retry rule (6.1) would have made up to two
more attempts within the deadline, and the other two steps would not have
been affected.

## 9. Provider abstraction (L) [PROPOSED]

### 9.1 What is committed, and what is not

The spec commits to **no vendor, no model and no price**. Which providers
are evaluated, and the monthly budget, is [README open question 2](./README.md#open-questions)
(phase gate: Phase 2). The code is written against Protocols, and tests run
on a `fake` provider, so Phase 2 can start without the answer.

Evaluation criteria for choosing providers (for the open question):

| Criterion | Why |
| :--- | :--- |
| Arabic quality, Egyptian dialect | The users are in Egypt. Measured on the Arabic evaluation set |
| Tool calling reliability | Valid arguments, correct tool choice, parallel calls |
| Structured output validity | Schema-valid JSON rate, with a native JSON-schema mode preferred |
| Latency from the VPS | Time to first token and total, measured from the VPS region |
| Cost per run | Against `AI_MAX_RUN_COST_MICROS` and the monthly budget |
| Data-use terms | No training on user data. Retention. Location of processing |
| Streaming | Token streaming with usage at the end |
| Rate limits and availability | Enough for 20 active runs. Status history |
| Fallback fit | Two providers whose features overlap enough to swap |

### 9.2 Types

```python
# app/providers/base.py
from collections.abc import AsyncIterator
from typing import Generic, Literal, Protocol, TypeVar
from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T", bound=BaseModel)

Role = Literal["system", "user", "assistant", "tool"]


class ChatMessage(BaseModel):
    model_config = ConfigDict(frozen=True)
    role: Role
    content: str
    tool_call_id: str | None = None          # role "tool"
    tool_calls: list[ToolCall] = Field(default_factory=list)  # role "assistant"


class ToolSpecForModel(BaseModel):
    """What the model is shown about a tool. Built from the registry."""
    model_config = ConfigDict(frozen=True)
    name: str
    description: str
    input_json_schema: dict[str, object]


class Usage(BaseModel):
    model_config = ConfigDict(frozen=True)
    input_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)
    cached_input_tokens: int = Field(default=0, ge=0)

    def __add__(self, other: "Usage") -> "Usage":
        return Usage(
            input_tokens=self.input_tokens + other.input_tokens,
            output_tokens=self.output_tokens + other.output_tokens,
            cached_input_tokens=self.cached_input_tokens + other.cached_input_tokens,
        )


class ChatRequest(BaseModel):
    model_config = ConfigDict(frozen=True)
    model: str                                # chosen by the router, from config
    messages: list[ChatMessage]
    tools: list[ToolSpecForModel] = Field(default_factory=list)
    tool_choice: Literal["auto", "none", "required"] = "auto"
    max_output_tokens: int = Field(gt=0)
    temperature: float = Field(default=0.2, ge=0, le=1)
    timeout_s: float = Field(gt=0)


class ChatResponse(BaseModel):
    model_config = ConfigDict(frozen=True)
    text: str
    tool_calls: list[ToolCall]                # normalised, provider-independent
    usage: Usage
    finish_reason: Literal["stop", "length", "tool_calls", "content_filter", "error"]
    provider: str
    model: str
    latency_ms: int


class StructuredRequest(BaseModel, Generic[T]):
    model_config = ConfigDict(frozen=True, arbitrary_types_allowed=True)
    chat: ChatRequest
    output_model: type[T]                     # the Pydantic model to fill


class StructuredResponse(BaseModel, Generic[T]):
    model_config = ConfigDict(frozen=True)
    value: T
    usage: Usage
    provider: str
    model: str
    latency_ms: int
    repaired: bool                            # a repair attempt was needed


class StreamDelta(BaseModel):
    model_config = ConfigDict(frozen=True)
    kind: Literal["text", "tool_call", "usage", "done"]
    text: str | None = None
    tool_call: ToolCall | None = None          # emitted whole, when complete
    usage: Usage | None = None


class ProviderHealth(BaseModel):
    model_config = ConfigDict(frozen=True)
    ok: bool
    checked_at_monotonic: float


class ProviderAdapter(Protocol):
    name: str

    async def chat(self, req: ChatRequest) -> ChatResponse: ...

    async def structured(
        self, req: StructuredRequest[T]
    ) -> StructuredResponse[T]: ...
        # Uses the provider's native JSON-schema mode if it has one,
        # else JSON in text plus validation. Never returns an unvalidated value.

    def stream(self, req: ChatRequest) -> AsyncIterator[StreamDelta]: ...
        # Text deltas, then optional whole tool calls, then usage, then done.

    async def health(self) -> ProviderHealth: ...
```

Normalisation rules:

- Every adapter converts its vendor's tool-call format into `ToolCall`
  (`call_id`, `name`, validated `arguments` dict). A tool name the model
  invents is returned as a `ToolCall` and **rejected later by the policy
  engine**, not silently dropped by the adapter.
- Every adapter fills `Usage` from the vendor's counts. If a vendor returns
  none, the adapter estimates from text length and sets a flag in the log.
  An estimated usage is never presented as measured.
- Errors are mapped to `ProviderError(kind, retryable, retry_after_s)` with
  `kind` in `timeout`, `rate_limited`, `unavailable`, `bad_request`,
  `content_filter`, `auth`. `auth` and `bad_request` are never retried and
  open the breaker only for `auth`.
- The adapters set no vendor-specific field outside their own file.

### 9.3 Cost estimation

```python
# app/providers/pricing.py
class ModelPrice(BaseModel):
    model_config = ConfigDict(frozen=True)
    input_micros_per_mtok: int       # USD micro-units per 1,000,000 input tokens
    output_micros_per_mtok: int
    cached_input_micros_per_mtok: int | None = None

class PriceTable(BaseModel):
    prices: dict[str, ModelPrice]    # key: "<provider>/<model>"

    def cost_micros(self, key: str, usage: Usage) -> int:
        p = self.prices[key]
        cached = usage.cached_input_tokens
        fresh = usage.input_tokens - cached
        cached_rate = p.cached_input_micros_per_mtok or p.input_micros_per_mtok
        total = (
            fresh * p.input_micros_per_mtok
            + cached * cached_rate
            + usage.output_tokens * p.output_micros_per_mtok
        )
        return -(-total // 1_000_000)   # ceiling, integer micros
```

- Prices live in **config** (`services/ai/config/models.toml`, **[New name]**),
  not in code, and are copied by hand from the vendor's price page when a
  model is added. Each entry has an `as_of` date. A price older than 90
  days logs a warning at startup.
- Cost is an **estimate** derived from `Usage` and the table. It is stored as
  `cost_micros` on the run and the tool-free model calls. It is not a
  measurement of the vendor's invoice. Reconciliation with the invoice is a
  monthly manual step [OPEN].
- Before a call, the router computes a **pre-call estimate** from the
  input size and `max_output_tokens`, to enforce the run budget.

### 9.4 Model router

Tiers (names are ours, not a vendor's):

| Tier | For | Properties wanted |
| :--- | :--- | :--- |
| `small` | intent extraction, relevance judge, context summary | Fast, cheap, structured output works, Arabic adequate |
| `large` | planning on iteration 1, the answer text | Better Arabic and tool use. Streams |

Tasks and their default tier:

| Task | Default tier | Output |
| :--- | :--- | :--- |
| `intent` | small | structured |
| `plan` | large for iteration 1, small afterwards | structured (or tool calls) |
| `judge` | small | structured |
| `summarize_context` | small | text |
| `answer` | large | stream |
| `title` | small | text. [FUTURE]: v1 titles are first words ([README open question 10](./README.md#open-questions)) |

```python
# app/providers/router.py
ModelTask = Literal["intent", "plan", "judge", "summarize_context", "answer", "title"]
Tier = Literal["small", "large"]

class ModelChoice(BaseModel):
    model_config = ConfigDict(frozen=True)
    provider: str
    model: str
    tier: Tier
    price_key: str
    reason: Literal["default", "downgraded_budget", "downgraded_deadline",
                    "fallback_provider", "forced"]

class RouterState(BaseModel):
    remaining_cost_micros: int
    remaining_deadline_s: float
    tool_calling_needed: bool
    structured_needed: bool
    stream_needed: bool
```

Routing, in order:

1. Start from the task's default tier.
2. **Complexity.** `plan` uses `large` only on iteration 1, or when the
   previous plan produced no valid step.
3. **Cost.** If the pre-call estimate for the tier exceeds the remaining
   run budget, move down one tier. If `small` doesn't fit either, return no
   choice. The caller uses its deterministic fallback.
4. **Latency.** If `remaining_deadline_s` is under 12 s (proposed), prefer
   `small`, and skip `judge`.
5. **Capability.** Drop providers or models that lack a needed capability
   (tool calling, structured output, streaming) per `models.toml`.
6. **Health.** Skip a provider whose breaker is open (section 9.5).
7. **Fallback order.** The order is `AI_PROVIDER_PRIMARY` then
   `AI_PROVIDER_FALLBACK`. If both are down, no choice: deterministic
   fallbacks (rule-based plan, template response). A run with no intent
   possible fails with `provider_unavailable`.

`models.toml` shape (illustrative placeholders, no vendor named):

```toml
[providers.example_a]
enabled = true
[providers.example_a.tiers]
small = "<model-id-small>"
large = "<model-id-large>"
[providers.example_a.capabilities]
tool_calling = true
structured_output = true
streaming = true
arabic_eval_score = 0.0    # filled from the evaluation set, never guessed
[providers.example_a.prices."<model-id-small>"]
as_of = "YYYY-MM-DD"
input_micros_per_mtok = 0
output_micros_per_mtok = 0
```

### 9.5 Circuit breaker

One breaker per provider, in `core/circuit.py`, in process:

| State | Behaviour | Moves to |
| :--- | :--- | :--- |
| closed | Calls go through. Failures are counted in a 60 s window | open when 5 consecutive failures, or at least 50% failures over at least 10 calls in the window (proposed) |
| open | Calls fail fast with `ProviderError(unavailable)`. The router skips it | half-open after 30 s (proposed) |
| half-open | One probe call at a time | closed on a success, open on a failure |

Only `timeout`, `unavailable`, `rate_limited` (when sustained) and `auth`
count as failures. A `bad_request` or `content_filter` does not.
The breaker state is exported as a metric and shown in `/readyz` as
informational only. An open breaker does **not** make `/readyz` fail while a
fallback is healthy. When both are open, `/readyz` still answers 200 (the
service can answer from templates and history), and the run fails with
`provider_unavailable`. This keeps the AI screens reading old conversations
usable. [OPEN] Decide at Phase 2 whether `/health.ai` should also go false
when no provider is usable.

### 9.6 The fake provider

`providers/fake.py` is a `ProviderAdapter` driven by a script:

```python
class ScriptedTurn(BaseModel):
    model_config = ConfigDict(frozen=True)
    task: ModelTask | None = None          # match by task, or None for next in order
    text: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list)
    structured: dict[str, object] | None = None   # validated against the output model
    usage: Usage = Usage(input_tokens=100, output_tokens=50)
    delay_s: float = 0.0
    error: ProviderErrorKind | None = None  # raise this instead
    stream_chunks: list[str] = Field(default_factory=list)
```

- Deterministic. No network. The same script gives the same run.
- Used by unit tests, integration tests, contract tests and the CI runtime
  tests. Real providers are used only in the evaluation job, which is not
  a merge gate ([testing-and-evaluation.md](./testing-and-evaluation.md)).
- It can simulate each failure in section 6: timeout, 429, 5xx, a bad
  structured output (to test repair), a slow stream, and a tool name the
  model invented.
- `AI_PROVIDER_PRIMARY=fake` is allowed in dev and test. The service
  refuses to start with `fake` when `SENTRY_ENVIRONMENT=production`.

## 10. Names this document defines

| Name | Where |
| :--- | :--- |
| `IntentFrame`, `NeedItem`, `Plan`, `PlanStep`, `Candidate`, `AgentState`, `RunBudget`, `Deadline` | Python models in `services/ai/app/agents`, `core` |
| Evidence classes 0 to 3, rules E1 to E5, S1 to S6 | this file |
| `ai.clarify.whichNeed`, `ai.clarify.whereAreYou`, `ai.clarify.confirmArea` | i18n keys |
| `ai.notice.partialResults`, `ai.notice.radiusWidened`, `ai.notice.medicineUnknown` | i18n keys |
| `ai:active:<userId>`, `ai:cancel:<runId>` | Redis keys (the event stream key is the README's) |
| `limit_hit` | proposed column on `ai.agent_runs`, see [database-design.md](./database-design.md) |
| `services/ai/config/models.toml` | **Not built**: tiers and prices are env (`AI_MODEL_SMALL`, `AI_MODEL_LARGE`, `AI_MODEL_FALLBACK`, `AI_MODEL_PRICES`), see [fastapi-service-specification.md § 0.1](./fastapi-service-specification.md) |
| `run.failed` reasons | the one list is `RunFailReason` in [streaming-protocol.md](./streaming-protocol.md) |

## 11. Phase 3 as built [EXISTING] (2026-12-16)

The Hawaleak loop of sections 2 to 4 is `app/runtime/discovery.py` (`DiscoveryPipeline`), with `intent.py` (understanding), `search.py` (plan steps, evidence, merge, stop rules, expansion, ranking, confidence), `response.py` (`ResponseBuilder`), `medicine.py` and `texts.py`. `AgentLoop(discovery=True)` runs it; the Phase 2 plan loop stays for tests with fake tools. `build_run_manager` turns it on whenever it builds the real registry.

What differs from the text above:

| Spec said | Built | Why |
| :--- | :--- | :--- |
| Iteration 1 plan from a large-tier model | Deterministic plan (`first_plan`); no planner model call | $5 a month. A run costs one small-tier call (intent), plus at most one judge call |
| Phrasings made by the model when E4 fires | The intent call returns up to 3 `alt_phrasings` per need | One call instead of one per E4 |
| `places.nearby` for radius with no category | The ladder runs only for categories (valid hints, or the pharmacy slug for medicine). With none, E3 does not apply and E4 may | `places.search` is bounded by its area, so a radius adds nothing to a text search; a nearby call with no category returns every kind of place |
| Text written by the large tier | A fixed template by default. `AI_ANSWER_WITH_MODEL=true` adds one answer call (`ANSWER_SYSTEM_PROMPT`, 200 tokens); its text goes through `evaluate_text` and `ground_text` and falls back to the template | Cost |
| Class 2 is class 0 for a `place` need | For `place` and `medicine` needs the sort value is name 0, category 0.5, offering 0.9 | Keeps "name first" and counts the category as strong evidence |
| `urgency = open_now` closed places counted in a notice | Closed places are removed from the list when an open or unknown one exists; there is no notice key for the count | `NoticeKey` has no such key |
| Messages that are not searches (2026-12-17) | `IntentFrame.request_kind` (`search`, `about_assistant`, `greeting`, `thanks`, `out_of_scope`) comes from the same intent call; `chitchat.detect_kind` (Egyptian, MSA, English, Franco keywords) backs it up and wins over the model, and a medicine word always means `search`. Any other kind skips tools and the location gate and ends with one fixed-template `text` part (`CHAT_TEXTS`, ar and en) carrying 3 `suggestions` (`CHAT_SUGGESTIONS`), and `run.completed.outcome = conversational`. One intent call, no judge call. The about answer says who the assistant is and that availability is not confirmed, and never names a model or a company | A greeting used to run a full search or two questions |
| `nothingFound` notice | Carries `radiusKm`, the widest radius that actually ran; without one it carries no params and the app shows its `nothingFoundPlain` wording | The raw `{radiusKm}` showed in the app |
| Phases `understanding`, `retrieving_context` | Emitted. `retrieving_context` is emitted before the no-tool clarification gate, so a request with no location ends after it with zero tool calls | |
| Result parts | Built (text, place_cards, map, action_proposal, notice, clarification) and returned in `AgentOutcome.parts`. Not persisted or sent: that is Phase 4 | `message_parts` and `workspace.updated` are Phase 4 |
| Tool output to the model | `observation()` and the judge and answer prompts use the compact projection of [tool-contracts.md § 8.2](./tool-contracts.md#82-the-model-facing-projection-fastapi) in a `<tool_result>` block | |

Medicine enforcement points (all in code, none needs the model to behave): (1) the intent frame, then `enforce_medicine` with the keyword list in `medicine.py` (Arabic dialect, MSA, English, Franco-Arabic) flags every need it touches and sets `urgency=open_now`; (2) `first_plan` never puts a medicine need text in `q` and searches only the pharmacy category from `categories.list`; (3) `DefaultPolicyEngine.check_tool_call` refuses (`medicine_rule`) any `places.search` whose `q` is a medicine word or a flagged need text; (4) `evaluate_text` replaces any text that mentions availability, stock, selling or holding (negations included) with a template, for model text and templates alike; (5) `guard_parts` re-checks every text part, forces every card to `availability: unknown`, and adds `medicineUnknown` if missing. No pharmacy category in `categories.list`: no search, notices `categoryNotAvailable` and `medicineUnknown`. For every other request the same check blocks affirmative availability claims while allowing "not confirmed, call first".

Errors: `unauthorized` (401, 403) ends the run `tool_auth`; `rate_limited` (429) stops tool calls and ends with what exists; all searches failing ends `tools_unavailable`. Tool events carry the tool name, a status key (`ai.status.retrievingContext` for `categories.list` and `areas.resolve`, `ai.status.searching` otherwise), duration, `ok`, a result count from `items` and a failure kind. Never arguments.
