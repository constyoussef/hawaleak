# Location and search

Status: **Specification, 2026-12-16. Not built.** Covers brief § K. It owns:
the location context contract, accuracy rules, what is stored, the numbers
of the radius ladder, how places from several tool calls are merged, the
confidence label, and the availability wording.

It does **not** own the agent's decision logic (when to expand, when to ask,
when to stop). That is [agent-runtime.md](./agent-runtime.md). It does not own
the tool schemas ([tool-contracts.md](./tool-contracts.md)) or the card
payloads ([streaming-protocol.md](./streaming-protocol.md#5-user-visible-parts-proposed)).
The README ([canonical core](./README.md)) wins over this document.

Status tags: **[EXISTING]**, **[PROPOSED]**, **[CHANGE]**, **[OPEN]**,
**[FUTURE]** as in the [README legend](./README.md#status-legend-used-in-every-document).

## 1. What exists today [EXISTING]

| Fact | Where |
| :--- | :--- |
| `GET /places/browse` searches **inside one area**: up to 1000 candidates by Prisma `findMany`, matched in memory. `q` is at most 60 characters. `area` defaults to the legacy pilot area. Non-LIVE areas are staff only | `apps/api/src/modules/places/places-discovery.service.ts`, `dto/public-query.dto.ts` |
| Browse gives `distanceKm` only when the user's point is within **area radius + 5 km** (`AREA_MARGIN_KM`). Else no distance and no distance sort | `places-discovery.service.ts` |
| Browse match tiers: `name`, `category`, `offering`, `district` (`SearchMatch`). Menu item names are searched but never returned | `places/search.ts` |
| Browse order: match tier, then open status, then distance if location was used else rating, then name | `places/browse.ts` |
| `GET /places/nearby`: `lat`, `lng`, `radiusKm` 0.1 to 50 (default 10), `limit` 1 to 50 (default 20), optional `category`. PostGIS `ST_DWithin` and `<->`, sphere maths. **No text query.** Only places in LIVE areas that are published. Nearest first. `distanceKm` rounded to 0.1 | `places-discovery.service.ts`, `NearbyQueryDto` |
| Distances are straight-line and say so ([ADR-050](../../decisions/ADR-050.md)). `distanceKm` uses the same sphere maths in both paths so a place never shows two distances | `places/geo.ts` |
| `GET /areas/resolve?lat&lng` returns `{ area, inside, distanceKm }` over **LIVE** areas only | `area/area.service.ts` |
| `Place.rating` defaults to 4.5 and is not a real review score | `place.prisma` |
| Open status (`openNow`, `closesAt`, `opensAt`) comes from `hours.ts` in `Africa/Cairo` | `places/hours.ts` |
| Categories are **data** (`Category`, `slug` unique, `keywords`). The migration seeds six: `pharmacy`, `restaurant`, `clinic`, `cafe`, `barbershop`, `gym`. Admins can add more. No `stationery`, `bookshop`, `supermarket` or `kiosk` category is seeded anywhere in the repo | `apps/api/prisma/migrations/20261209120000_categories_as_data`, `apps/mobile/src/lib/builtinCategories.ts` |
| `Place.offerings` is free text, searched ("بيتزا، كريب") | `place.prisma` |
| Faqous demo set (dev only) | `apps/api/prisma/demo/faqous.json`, `seed:demo:faqous` |
| Client location: foreground only, last known fix up to 5 minutes old and accuracy 500 m or better, else a Balanced fix. Denial gives null, and the area picker is the fallback | `apps/mobile/src/hooks/useUserLocation.ts`, `src/app/areas.tsx`, `useAreaStore` |
| Medicine availability is forbidden ([ADR-040](../../decisions/ADR-040.md), [ADR-059](../../decisions/ADR-059.md)) | README ADR-074 answer 4 |
| ADR-051 (SQL search) is **planned**, not built. Its future order adds distance **band** and location verification | `docs/decisions/ADR-051.md` |

## 2. Location context contract [PROPOSED]

The app sends a location context with each message
(`POST /ai/conversations/:id/messages`). Foreground only
([ADR-071](../../decisions/ADR-071.md)); the app never sends a background fix.

```ts
// packages/types/src/ai/location.ts

export type LocationContext =
  | {
      mode: 'gps';
      lat: number;          // at most 5 decimals (about 1 m)
      lng: number;          // at most 5 decimals
      accuracyM: number;    // metres, from the device fix
      capturedAt: string;   // ISO-8601 UTC, when the fix was taken
    }
  | { mode: 'area'; areaSlug: string }  // a managed Area.slug (the area picker)
  | { mode: 'none' };
```

```python
# services/ai/app/contracts/location.py
from datetime import datetime
from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class _Wire(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="forbid", frozen=True
    )


class GpsLocation(_Wire):
    mode: Literal["gps"]
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy_m: float = Field(ge=0, le=100_000)
    captured_at: datetime


class AreaLocation(_Wire):
    mode: Literal["area"]
    area_slug: str = Field(pattern=r"^[a-z][a-z0-9-]{1,39}$")  # same as BrowseQueryDto.area


class NoLocation(_Wire):
    mode: Literal["none"]


LocationContext = Annotated[
    Union[GpsLocation, AreaLocation, NoLocation], Field(discriminator="mode")
]
```

### Validation in NestJS [PROPOSED]

NestJS validates the field in the send DTO
([nestjs-api-specification.md](./nestjs-api-specification.md)). A failure is
`400 AI_LOCATION_INVALID` ([README](./README.md#error-codes-upper_snake-in-the-code-field)).

| Rule | Detail |
| :--- | :--- |
| Shape | `mode` is one of the three. Unknown fields are refused (`whitelist`) |
| Range | `lat` passes `IsLatitude`, `lng` passes `IsLongitude`, both finite numbers (the same validators as `BrowseQueryDto` and `NearbyQueryDto`) |
| Precision | More than 5 decimals are **rounded to 5**, not refused |
| Accuracy | `accuracyM` between 0 and 100000 |
| Age | `capturedAt` is not more than 60 s in the future (clock skew) and not **older than 10 minutes**. The **app** promises 5 minutes: it refreshes any fix older than that before sending (the same 5 minutes as `useUserLocation`'s `maxAge`). The server's 10 minutes is slack for slow networks and retries, and matches [nestjs-api-specification.md § 6](./nestjs-api-specification.md). An older fix gets `AI_LOCATION_INVALID`, and the app refreshes once and re-sends |
| Area mode | `areaSlug` must exist and be `LIVE` (non-LIVE areas are staff only today) |

**Decision: a GPS point outside every live area is accepted, not refused.**
The brief asked whether to require that the point resolves to a live area or
sits within area radius plus margin. Refusing would stop the agent from
telling a user in Cairo, honestly, that Hawaleak doesn't cover their area yet
(a `nothingFound` or out-of-area notice; [agent-runtime.md § 4.2](./agent-runtime.md)
already makes `areas.resolve` the first call). A fixed Egypt bounding box was
also considered and rejected: it adds a hard-coded rule that must change with
every launch, and the range check plus the area check inside the runtime are
enough.

**Area mode.** `{ mode: 'area', areaSlug }` carries no point. The runtime gets the area's centre and radius from the `areas.resolve` tool (`GET /areas`), and may use the centre to **find** candidates with `places.nearby`. A distance measured from an area centre is **not the user's distance**: in area mode every card's `distanceKm` is `null`, the distance sort key is skipped, and the card shows no distance line. The gateway sends no point in area mode ([nestjs-api-specification.md § 6.4](./nestjs-api-specification.md)), and FastAPI's run request uses this same `LocationContext`.

The message request body is part of the `request_hash`
([database-design.md](./database-design.md)). NestJS forwards the validated
context to FastAPI inside the run request. FastAPI never reads location from
any other source.

## 3. Retention [PROPOSED]

Decision: **store only a coarse position, and as little as possible.**

| Place | What is kept | Why |
| :--- | :--- | :--- |
| App memory | The fix for the length of the send | Needed to send |
| NestJS | Nothing stored. It validates and forwards. It must not log coordinates | Log lines carry request id and run id, not coordinates |
| FastAPI memory | The precise point for the run, in the run context | The `places.nearby` call needs it, and `distanceKm` must be right |
| The tool call to NestJS | Full precision (5 decimals), in the request body over the private network | Same reason. Never in a URL, so it can't land in access logs |
| `ai.tool_executions.input` | **Rounded to 3 decimals** (about 110 m) before the row is written | Enough to debug a search, not enough to find a door ([database-design.md](./database-design.md)) |
| `ai.conversation_context` | `location_mode`, `area_slug`, and `lat`, `lng` **rounded to 3 decimals** with `location_updated_at` | Lets a follow-up ("and cheaper ones?") work without a new fix. A job clears the point after 24 hours ([database-design.md](./database-design.md)) |
| Redis event buffer | **No coordinates of the user.** Events carry place pins, never the user's point | Streaming events are replayed and logged more freely |
| Logs, traces, Sentry | No coordinates. Area slug and rounded distance only | |
| Messages and parts | The user's coordinates are never put in a part. A `map` part has `showUserLocation`, and the app draws its own dot | |

Why 3 decimals and not none: the ladder starts at 1 km, so 110 m of blur
doesn't change a result. Why not nothing at all: the next message may come
from a conversation the user left open for a minute, and asking for
permission again for every follow-up is a worse experience. The stored point
is a **fallback only**: it is used if the new message carries no fix, and
only when `location_updated_at` is **no more than 30 minutes old** (**[OPEN]**:
30 min and the 24 h clear are proposals). A newer message with `mode: 'area'`
or `'none'` overwrites the row. Deleting the conversation deletes the row;
account deletion deletes all.

This links a coarse location to an account until deletion, which is the
exception ADR-074 already records against [ADR-049](../../decisions/ADR-049.md).
The privacy page must say it ([README open question 4](./README.md#open-questions)).

## 4. Accuracy handling [PROPOSED]

`accuracyM` is the device's reported horizontal accuracy. The app asks for a
fix of 500 m or better where it can (`requiredAccuracy: 500` on the cached
fix); a fresh Balanced fix can still be worse.

| `accuracyM` | Class | What the runtime does |
| :--- | :--- | :--- |
| 0 to 500 | precise | Normal. Start at the first rung of the ladder (1 km) |
| over 500 to 5000 | approximate | Add the `locationApproximate` notice. **Radius floor:** the first rung is the smallest ladder rung that is at least `max(1 km, accuracyM / 1000)`. Distances are still shown, "about N km" |
| over 5000 | area-level | The point says little. If the request is urgent (`urgency = open_now`), ask `ai.clarify.confirmArea` ([agent-runtime.md § 4.4](./agent-runtime.md)). Otherwise treat it like approximate with a floor rung of 7 km, and show the notice |

- The class is computed in FastAPI code, not by the model.
- Distances are measured from the reported point, whatever the accuracy. The app label stays "about N km (straight line)". There is no pretence of precision.
- `accuracyM` is not stored beyond the run (the `conversation_context` row has none).
- **Indoor and multi-floor buildings** (ADR-052) are not handled by the agent: it gives the straight-line distance and the place's own address and landmark fields if they come in the tool result.

## 5. Distance ownership [PROPOSED]

- **NestJS computes every distance.** Km, straight line, rounded to 0.1 (`round1`). `places.nearby` gives `distanceKm` from PostGIS; `places.search` gives it from haversine only when the point is within the area plus the 5 km margin; `places.details` gives none.
- **FastAPI never computes a distance**, never converts, never rounds again. The card's `distanceKm` is the tool's number, or `null`.
- A place with no distance sorts after places with one, within the same rank. The card hides the distance line. The agent never says a number the tool didn't give.
- The model's text may not contain a distance that isn't on a card (the grounding check in [agent-runtime.md § 3.9](./agent-runtime.md)).
- Labelling: "about N km (straight line)" ([ADR-050](../../decisions/ADR-050.md)); `distanceKind` is always `straight_line`. Walking time and driving time are **not** shown: no routing data exists, and no external routing provider is used ([ADR-055](../../decisions/ADR-055.md)).

## 6. Browse and nearby, and when each is used [PROPOSED]

| | `places.search` (wraps `browse`) | `places.nearby` (wraps `findNearby`) |
| :--- | :--- | :--- |
| Question it answers | "Which places in this area match these **words**?" | "Which places of this **kind** are within R km of this **point**?" |
| Text match | Yes: names, category words, offerings, district; Arabic normalised, typo tolerant | **None.** Only an optional `category` filter |
| Scope | **One area** (by slug). A point outside area plus 5 km gets no distance | **Pure radius**, in any LIVE area, 0.1 to 50 km |
| Distance | Only when the point is inside the margin | Always |
| Order | Match tier, open, distance or rating, name | Nearest first |
| Cap | 1000 candidates, page size at most 50 | `limit` at most 50 |
| Use it for | The thing the user named ("ورق", "قلم", a shop name) | Widening, and a category the planner picked |

Consequences:

1. The **radius ladder uses `places.nearby`**. `places.search` can't widen by radius, because it's area-bounded.
2. A **text need** ("ورق") can't be searched by radius. It is searched with `places.search` in the area, and the runtime combines it with nearby results by merging ([§ 8](#8-ranking-and-merging-proposed)).
3. If the user's point is **inside an area**, `places.search` plus `places.nearby` cover it. If the point is **outside every live area**, `areas.resolve` returns no area, and the agent says so. It never searches another area.
4. **Browse never leaves its area.** The agent must not loop over areas to find results ("search every area"): a tour of areas is a different request, and out of scope for v1.

## 7. Radius ladder (the numbers) [PROPOSED]

The decision logic is [agent-runtime.md § 4.1 to 4.2](./agent-runtime.md). The numbers are:

| Rung | `radiusKm` | Notes |
| :--- | :--- | :--- |
| R1 | 1 | First search, unless raised by the accuracy floor ([§ 4](#4-accuracy-handling-proposed)) |
| R2 | 3 | |
| R3 | 7 | |
| R4 | 15 | The end of the ladder in v1 |

- The tool's own cap is 50 km (`NearbyQueryDto`, `@Max(50)`). The DTO also rejects anything above it. The ladder never goes beyond R4.
- A widened search adds one `radiusWidened` notice with the final `radiusKm` (each step is in the trace events). The final `place_cards` part records `searchedRadiusKm`.
- A place found at a rung farther than the user's walking comfort isn't hidden: its distance is on the card, and the order is by evidence, open status and distance.
- Nothing within 15 km (and no category, phrasing or other move left) ends with an honest `nothingFound` notice, and an offer to pick another area or try other words. No invented fallback.

## 8. Ranking and merging [PROPOSED]

### 8.1 Within one tool result

NestJS's order is deterministic and is **kept**: FastAPI records each place's
position as `source_rank` and never reorders inside the result by itself. The
order is the one in [§ 1](#1-what-exists-today-existing) (match tier, open,
distance or rating, name for `places.search`; nearest for `places.nearby`).
ADR-051's future order (match tier, open now, **distance band**, location
verified, freshness, completeness, name) will replace it when SQL search is
built; the merge rules below are written so they still hold then.
The agent **never ranks by `rating`** (the default 4.5 isn't a review score).

### 8.2 Across several tool calls

[agent-runtime.md § 3.6 and 3.8](./agent-runtime.md) owns the algorithm. This
document sets these rules, which that algorithm follows:

| Step | Rule |
| :--- | :--- |
| 1 | **Dedupe by `placeId`.** One candidate per place. Keep the best evidence (lowest class) and the smallest `source_rank` |
| 2 | **Best match tier wins.** Evidence class 0 (offering match on the need's text), 1 (name), 2 (right category), 3 (nearby only). For a need of kind `place` ("a pharmacy"), class 2 counts as class 0 |
| 3 | **Open status.** Open now, then unknown hours, then closed. For `urgency = open_now`, closed places leave the main list and are counted in a notice |
| 4 | **Distance band of 500 m.** Compare `floor(distanceKm / 0.5)`, so 0.3 km and 0.4 km are the same band and fall through to the next key. This follows the ADR-051 founder answer (distance band). A place with no distance sorts after places with one |
| 5 | **Location status `VERIFIED`** before the others. `AiPlaceView.locationStatus` carries it ([tool-contracts.md § 8.1](./tool-contracts.md#81-the-nestjs-projection-aiplaceview)); `locationStatus` is not in `PUBLIC_OMIT` (`places/place-response.ts`) |
| 6 | More needs matched first (two-need requests). Then `source_rank`, then `placeId` as the final tie-break, so output is deterministic |

[agent-runtime.md § 3.8](./agent-runtime.md) applies these steps as its sort keys 1–5 (decided 2026-12-16 for the spec: 500 m band and verified key, to match ADR-051).

The model never reorders, adds or removes cards. At most 5 cards are shown
([agent-runtime.md § 3.8](./agent-runtime.md)).

## 9. Relevance and confidence [PROPOSED]

**Confidence** answers "how likely is it that this place has what the user
asked for?" It is not availability ([§ 10](#10-availability)) and not
distance. It is computed in code from the **evidence class**
([agent-runtime.md § 3.6](./agent-runtime.md)), never by the model.

| Evidence | Meaning | `confidence` | Example for "paper and a pen" |
| :--- | :--- | :--- | :--- |
| Class 0, `match = offering` on the item's text | The place's `offerings` text lists it | `high` | A place whose offerings include "ورق" |
| Class 1, `match = name` | The name says it | `high` | A shop named for stationery (when the name contains the word) |
| Class 2, right category | The place is of the category that fits (hinted or matched) | `medium` | A place of a stationery or bookshop category, if such a category exists in `categories.list` |
| Class 3, nearby only, generic category | A general place that **might** sell it | `low` | A supermarket or kiosk, only if that category exists in `categories.list` |
| Class 3 after the model's `likely` verdict | Moved to class 2 | `medium` | |
| Need of kind `place` (a pharmacy, a clinic) | Category match is the best evidence there is | `high` | A pharmacy for "I need a pharmacy" |

Rules:

- Confidence is **per card**, shown as a short label: `ai.confidence.high` ("Good match"), `medium` ("May have it"), `low` ("Possible, a general shop"). Text in [expo-workspace-integration.md § 19](./expo-workspace-integration.md#19-i18n-keys-proposed).
- A `low` card is never shown as the first card if a higher-confidence card exists, because evidence class is the first sort key.
- If **only** class 3 candidates exist, they are shown with a `categoryNotAvailable` notice that says so ("no place type matches; these general shops might have it"). The model may not upgrade them.
- `unlikely` (model verdict) removes a class 3 candidate.
- **Medicine:** every pharmacy is `high` (a pharmacy is the right kind of place), and the app hides the confidence label when the `medicineUnknown` notice is present, because "may have it" would imply stock ([§ 10.4](#104-the-medicine-rule)).
- Confidence says nothing about hours. A closed place can be `high`.

## 10. Availability

### 10.1 The four states [PROPOSED]

One of `verified`, `business_reported`, `unknown`, `outdated`
([README](./README.md#availability-states)).

| State | Meaning | Source today |
| :--- | :--- | :--- |
| `unknown` | Hawaleak has no information on whether the place has the thing | **Every result, today.** No table has availability with a timestamp |
| `business_reported` | The business said it has the thing, with a time | [FUTURE] BL4c catalog available flag with a time ([ADR-059](../../decisions/ADR-059.md)) |
| `outdated` | A `business_reported` value older than the freshness window | [FUTURE] derived |
| `verified` | Hawaleak checked it | [FUTURE] needs a verification process that doesn't exist |

[EXISTING] note: legacy `MenuItem.available` and `Product.stock`
(`place.prisma`) have no timestamp and no API uses them. They are **not** a
source of availability.

A match on `offerings` is **not** availability. "Lists paper in its
offerings" says what the place does or sells in general, in free text the
business wrote. It earns a `high` confidence label and the line "Listed
offering", but the availability state stays `unknown`.

### 10.2 Wording [PROPOSED]

The wording is static text in the app, by state (not model text). Keys and
strings are the same ones as in [expo-workspace-integration.md § 19](./expo-workspace-integration.md#19-i18n-keys-proposed).

| State | Key | ar | en | May the UI say it "has it"? |
| :--- | :--- | :--- | :--- | :--- |
| `unknown` | `ai.availability.unknown` | مش مؤكد إنه متوفر. كلّمهم قبل ما تروح. | Not confirmed. Call before you go. | **No.** Never "available", "in stock", "موجود", "متوفر" as a claim |
| `business_reported` | `ai.availability.business_reported` | المكان بلّغ إنه متوفر | The business reported it is available | Only as "the business reported", with the date from `availabilityCheckedAt` |
| `outdated` | `ai.availability.outdated` | المعلومة قديمة. اتأكد قبل ما تروح. | This may be out of date. Check before you go. | No |
| `verified` | `ai.availability.verified` | اتأكدنا إنه متوفر | Hawaleak checked that it is available | Yes, with the date. [FUTURE] |

Rules:

1. **Never** word `unknown` as available. No exceptions, including in model text. The policy engine rejects a text part that pairs a medicine need with availability words ([agent-runtime.md](./agent-runtime.md)). It should also reject availability claims for any need whose cards are all `unknown` (to be added with the runtime).
2. The card's `availability` and `availabilityCheckedAt` are copied from the tool result. The model never sets them. Today the tool result has none, so FastAPI sets `unknown` and `null`.
3. Wording for `unknown` is allowed to say what the user can **do** (call, WhatsApp), and what Hawaleak **can't tell**.
4. Confidence wording "may have it" is allowed because it is a likelihood, not a claim. It may not be rephrased as "has it".
5. A test checks that no card with `availability: 'unknown'` renders an affirmative availability line ([testing-and-evaluation.md](./testing-and-evaluation.md)). Required rate: 100 percent.

### 10.3 The outdated threshold [FUTURE] [OPEN]

Once a catalog exists, a `business_reported` value becomes `outdated` when
`availabilityCheckedAt` is older than the freshness window. Proposed: **7
days**. **[OPEN] founder to confirm**, and it may differ by category (a
bakery's stock changes daily; a bookshop's doesn't). The threshold is
computed in NestJS (it owns the data and the clock), and `availability` is
sent already derived, so FastAPI and the app never compute freshness.

### 10.4 The medicine rule

From [ADR-074](../../decisions/ADR-074.md) answer 4, [ADR-040](../../decisions/ADR-040.md), [ADR-059](../../decisions/ADR-059.md):

- The agent **never** says whether a medicine is available, sold or in stock. Not in text, not in a card, not in a comparison.
- For a medicine request it shows nearby **pharmacies**, open ones first (unknown hours next, closed last), with `call` and `whatsapp` proposals, and the `medicineUnknown` notice: "Hawaleak can't tell whether the medicine is there. Call first."
- `catalog.search` is never called for a medicine need, even after the catalog ships. No `product_cards` for medicine.
- All pharmacy cards have `availability: 'unknown'`.
- With no location, it asks for one (`ai.clarify.whereAreYou`), as for any place request.

## 11. Category exploration rule [PROPOSED]

- The agent may only explore categories whose **slug was returned by `categories.list` in this run**. A slug the model "remembers" or guesses is dropped and logged ([agent-runtime.md § 3.3](./agent-runtime.md)).
- Categories are data, so the list can differ by deployment and over time. The six seeded ones are an example, not a promise.
- If the user's need names a kind of shop that has no category (for example stationery), the agent **says so** with the `categoryNotAvailable` notice, and falls back to matching by words (`offerings`, names) and, only if present in the list, general categories at low confidence.
- It never invents a category name, and never shows a category label it didn't get from the tool. Category display names come from the app's own category cache by slug.

## 12. Paper and pen at the search level [PROPOSED]

A user sits in a café in Faqous (the pilot area) and asks, in Egyptian
Arabic, "وين ألاقي ورق وقلم قريب مني؟". The walkthrough shows what the
search layer does. It does **not** claim any result exists: it depends on the
data. The first branch of each step that depends on data is shown.

Context: the app has permission and sends `{ mode: 'gps', lat, lng, accuracyM: 30, capturedAt }`. Precise, so the ladder starts at 1 km.

| Step | What happens | Tool |
| :--- | :--- | :--- |
| 1 | Understand: two needs, "ورق" and "قلم" (kind `product`), location `near_me`. Category hints are guesses and are dropped unless the list has them | none (small model) |
| 2 | Resolve context: the area and the category list | `areas.resolve`, `categories.list` |
| 3 | Search: words per need inside the area, and nearby for hinted categories (only those in the list) at 1 km | `places.search` for "ورق", `places.search` for "قلم", `places.nearby` per valid hint |
| 4 | Evaluate each place's evidence class. Count relevant and open | code |
| 5 | If few: another category (in the list), then 3 km, 7 km, 15 km, then another phrasing ("قرطاسية", "مكتبة") | per [agent-runtime.md § 4](./agent-runtime.md) |
| 6 | Rank (evidence, open, distance band, needs matched). Build cards, map, actions | code |

What the user sees depends on the data. Four cases:

| Case | Data situation | Result |
| :--- | :--- | :--- |
| A | Some places list "ورق" or "قلم" in `offerings`, or are named for it | Cards with `matchReason: 'offering'` or `'name'`, `confidence: 'high'`, `availability: 'unknown'`. The line says "Listed offering", never "has it". Directions and call proposed for the top place |
| B | No place lists them, and `categories.list` has **no** stationery category, but has a general category such as supermarkets or kiosks | A `categoryNotAvailable` notice. Cards of the general category, `confidence: 'low'`, `matchReason: 'category'`. The text says plainly they are general shops that **might** have it |
| C | No stationery category and no general category, nothing matched by words (**the situation with only the six seeded categories**) | The ladder runs to 15 km, then an honest `nothingFound` notice. No cards, no invented alternatives. An offer: choose another area, or try another word |
| D | The category exists and has places, but the user is more than 15 km from any | `nothingFound` with `searchedRadiusKm: 15` |

With only the six seeded categories (restaurant, cafe, pharmacy, clinic,
barbershop, gym), case C is the likely outcome today unless offerings text
mentions paper or pens. That is a data fact the agent reports as it is. The
product answer is to add categories and offerings as data, not to loosen the
agent.

Variant walkthroughs (location denied, English query, Franco-Arabic,
mid-run disconnect) are in [testing-and-evaluation.md](./testing-and-evaluation.md).

## 13. Open items

| Item | Status |
| :--- | :--- |
| 30 min fallback age and 24 h clear of the stored point | [OPEN] proposals |
| 500 m distance band and verified-location key | Settled 2026-12-16: used by agent-runtime.md § 3.8 |
| Is `locationStatus` in the public tool output? | [OPEN] tool-contracts.md |
| Outdated threshold (proposed 7 days, may differ by category) | [OPEN] founder, [FUTURE] |
| Accuracy bands 500 m and 5000 m | [OPEN] proposals, tune with real fixes |
| Which daily-needs categories exist as data (stationery, bookshop, supermarket, kiosk) | [OPEN] data work, outside this spec |
| Catalog availability and `business_reported` | [FUTURE] BL4c, ADR-059 |

## 14. Phase 3 as built [EXISTING] (2026-12-16)

Implemented in `services/ai/app/runtime/search.py` and `discovery.py`; details and deviations in [agent-runtime.md § 11](./agent-runtime.md#11-phase-3-as-built-existing-2026-12-16).

- Ladder 1, 3, 7, 15 km. The first rung is the accuracy floor (`floor_rung`): over 500 m up to 5000 m the smallest rung at least `max(1 km, accuracyM / 1000)`, over 5000 m the 7 km rung. A floor is not a widening; later rungs end in one `radiusWidened` notice with the final `radiusKm`. `locationApproximate` is added when `accuracyM > 500`. The over-5000 m "ask to confirm the area" question is asked when `urgency = open_now` or the request is medicine.
- Point checks: a GPS point whose `areas.resolve` gives no area, or an area farther than 5 km, ends with `resultsOutsideArea` and no search; inside the 5 km margin it searches with that area slug and adds the notice.
- Area mode: `areas.resolve` with no point lists the areas, the slug's centre finds candidates with `places.nearby`, `places.search` is sent the slug and no point, and every card `distanceKm` is `null`. The distance key is skipped.
- Ranking: evidence class, open status, 500 m band (`floor(km / 0.5)`, no distance after), `VERIFIED` first, more needs matched, NestJS position, place id; with two or more needs a place matching all needs and not closed is lifted first. Rating is never read. At most 5 cards. Confidence is computed in code (§ 9) and a `place` or `medicine` need is always `high`.
- Availability: every card is `unknown` and `availabilityCheckedAt` is `null`, forced again in `guard_parts`.
