# Hawaleak Delivery (حواليك دليفري): product and architecture plan

Status: **Approved direction 2026-12-16** (founder). Open questions are listed at the end, under "Open, to decide at their step". Decisions: [ADR-056](../decisions/ADR-056.md) (requests from businesses, independent riders), [ADR-057](../decisions/ADR-057.md) (colours from the logo), [ADR-060](../decisions/ADR-060.md) (order of work). Evidence for the repo facts was gathered on 2026-12-15 and 2026-12-16; re-check a path before building on it.

Facts about the repo carry `path:line`. Anything I inferred is marked "(inferred)". Production `/health` reported `riders: true` on 2026-12-15, so the `RIDERS` flag is on in production, unlike the docs say.

## The recommendation in one page

1. **Build a request layer on top of what P7.0 built.** Add a `DeliveryRequest` (who asked, what, from where to where, fee frozen at request time). Keep `DeliveryTask` as "one rider's attempt to run it". Add `DeliveryOffer` rows (time-limited, one per rider). This is model (b) in section 8. It is additive, and it lets shops, admins and later customers all use one contract.
2. **Put the guarantees in the database, not only in code.** Four partial unique indexes and a handful of check constraints (section 8.4). Today "one rider, one active task" is only a row lock plus a count (`apps/api/src/modules/riders/admin-delivery.service.ts:117-123`), and no test has ever run it against real Postgres.
3. **Pilot cash model: A plus "B-lite", per shop, subject to the lawyer.** A: the rider collects only the delivery fee. B-lite, for shops that opt in: the rider also collects the goods money, which belongs to the shop and is handed back to the shop itself in the same shift. It never passes through Hawaleak; the app only records "collected" and "handed back, confirmed by the shop", with a cash cap per run and per rider. The rider-to-shop debt is kept apart from the rider-to-Hawaleak balance. Money is integer piasters in an append-only ledger. No wallet.
4. **Sign-in for the pilot needs no SMS provider.** Admin sends an invite, the rider sets a password (a small change from today). OTP is built behind an interface and switched on when a provider exists. One person can be a shop owner and a rider on one phone.
5. **MVP = dispatch by offer to one chosen rider (who can accept or decline) + push for offers, cancellations and approvals + a redesigned rider app + shop requests + document review + a plain ledger.** Broadcast to several riders, live location, proof photos, customer requests: later.
6. **Four things must happen before any of this (phase 0):** per-app minimum version (today one global gate would lock riders out), CI for the two new apps, an OTA path for Delivery, and corrected documents plus new ADRs (ADR-042 order source and "Hawaleak riders", and the track order in `docs/plans/bl-business-location.md:21`).

---

## 1. Architecture assessment 

| Area | Today | Source |
| :--- | :--- | :--- |
| Backend | NestJS modular monolith, one Postgres (Prisma 7). Modules never read each other's tables. | `docs/decisions/ADR-044.md:16` |
| Identity | One `User` table (phone, password, one global role). A rider is a `User` (role USER) plus a `RiderProfile`; "rider" means profile ACTIVE, checked on every call. | `apps/api/prisma/schema/user.prisma:10-17`, `apps/api/src/modules/riders/rider.guard.ts:75-86` |
| Sessions | Short access token (15 min) plus rotating refresh. Audience `delivery` is set only by the rider login route, never by a client header. | `apps/api/src/modules/auth/client-context.ts:8-12,25-26`, `apps/api/src/modules/riders/riders.service.ts:42-46` |
| Permissions | A code map. `riders.manage` and `delivery.manage` are ADMIN-only and need the admin audience. No reviewer or dispatcher role exists. | `apps/api/src/modules/auth/permissions.ts:37-38,68,98-99` |
| Flags | `RIDERS` (off unless exactly `on`; 404 before auth). | `apps/api/src/modules/riders/riders-enabled.guard.ts:8-22` |
| Jobs | `@nestjs/schedule`, advisory lock, `JobRun` log. Existing jobs are hourly or daily. | `apps/api/src/modules/jobs/job-runner.ts:14-62` |
| Private files | Second R2 bucket, server-chosen keys, 5-minute signed links, audited views, retention job. JPEG-only and claim-specific. | `apps/api/src/modules/claims/evidence.service.ts:16-26,76-139`, `apps/api/src/modules/jobs/evidence-retention.job.ts:7-47` |
| Audit | `AuditEvent` through one helper; append-only by convention only (no trigger). | `apps/api/prisma/schema/business.prisma:127-143` |
| Push, SMS, OTP | None. No provider, no token table, no sender. | discovery notes, 2026-12-15 |
| Delivery app | Sign-in, password gate, availability, one active task, offline queue, history. No permissions declared. | `apps/mobile-delivery/app.config.ts:37`, `apps/mobile-delivery/src/store/useRiderStore.ts:115-266` |
| Admin | Riders page, task list, task detail, create test task. ADMIN only. | `apps/web/admin/src/components/layout/nav.ts:41-42` |

**What is solid and should be kept:** the event idempotency (`@@unique([taskId, clientEventId])`, `apps/api/prisma/schema/delivery.prisma:109`), the flagged-event design for stale offline taps (`rider-tasks.service.ts:233-261`), the guard that re-checks the rider on every call, the 404-not-403 rule for other people's tasks, and the offline queue that never reorders.

**What is thin:** one table of tasks with a single `riderId`; no requester, no money, no recipient, no documents, no offers, no location, no notifications, no real-Postgres test for delivery.

## 2. Application and module inventory

| Item | Status | Note |
| :--- | :--- | :--- |
| Hawaleak Consumer (`apps/mobile`) | BUILT | JS_BUILD 11 (`apps/mobile/src/lib/appVersion.ts:13`) |
| Hawaleak Business (`apps/mobile-business`) | PARTIAL | owner mode + team; catalogue empty; no delivery request feature |
| Hawaleak Delivery (`apps/mobile-delivery`) | PARTIAL | foundations only |
| Web: platform admin (`apps/web/admin`) | PARTIAL for delivery | |
| Web: business owner dashboard | PLANNED-ONLY | ADR-037; no code |
| API `riders` module | BUILT, thin | manual dispatch only |
| Requests, offers, dispatch | MISSING | |
| Onboarding, documents, review | MISSING | |
| Ledger, settlements, pricing | MISSING | |
| Push, OTP, SMS | MISSING | |
| Location, proof, incidents, support | MISSING | |
| Reports, audit viewer | MISSING | |

## 3. Conflicts and missing capabilities

The discovery pass found 19 conflicts between docs and code. The ones that change this plan:

| # | Conflict | Resolution in this plan |
| :--- | :--- | :--- |
| C1 | Docs say Delivery signs in by OTP; code is phone + password; no provider exists. | Invite-and-password for the pilot; OTP behind an interface (8.7). |
| C2 | `docs/ai/context.md:29` still says "no delivery operations". | Phase 0: rewrite the entry file. |
| C3 | ADR-042 says customers order and "Hawaleak riders" deliver; founder says businesses request, riders are independent. | New ADR (section 15, Q1). |
| C7 | "One app" in `context.md`, `docs/applications/*`, ADR-002. | Phase 0 doc pass. |
| C8 | Business web dashboard "retired" in product docs vs ADR-037. | Out of scope here; the delivery contract (section 10) is the same for app and web. |
| C10 | A rider cannot share a phone with an owner (`admin-riders.service.ts:62-66`). | Remove that rule; attach the profile to the existing user (8.7). |
| C11 | The Business & Location plan pauses P7 (`docs/plans/bl-business-location.md:21`). | Founder approval recorded in that plan (approved 2026-12-16). |
| C12 | One global `MIN_APP_JS_BUILD`; Delivery `JS_BUILD` is 1. | Phase 0: per-app gate. |

**Missing capabilities, ranked by what blocks a real pilot:** (1) a way for a shop to ask for a rider; (2) the money record; (3) rider onboarding with documents and review; (4) reassignment and rider drop-out; (5) notifications; (6) incidents; (7) location; (8) proof of delivery; (9) reports.

---

## 4. Product specification

### 4.1 What the product is

A way for a local shop to get something delivered by a nearby independent rider, who is vetted and paid per run. Delivery is one capability of Hawaleak's local ecosystem: "محتاج حاجة؟ هتلاقيها حواليك." It is not a general courier company, and it does not sell or hold goods.

### 4.2 People

| Who | Wants | First release |
| :--- | :--- | :--- |
| Rider (independent) | See the price before accepting, get paid fairly and on time, no surprises | Yes |
| Shop (Business app) | Ask for a rider in 20 seconds, know where the order is | Yes |
| Hawaleak staff | Vet riders, dispatch, handle problems, keep the money honest | Yes |
| Customer (recipient) | Get the order; be able to be called | Recipient only (no account) |
| Customer who requests a delivery | A later source | No (modelled, not built) |

### 4.3 Functional scope by area

| Area | MVP | Later |
| :--- | :--- | :--- |
| Onboarding | Invite or phone sign-up; personal info; ID, driving licence and vehicle licence photos; vehicle; working area; payout method; terms; admin review | OTP; selfie (only if a lawyer says it is justified); document expiry reminders |
| Home | Online/offline; active run; today's totals; offline banner | Open offers list; alerts; area heat |
| Offers | Staff offer a run to ONE chosen rider, who accepts or declines within a time. A logged staff override (assign without acceptance) exists only after a phone call. Push for a new offer, a cancellation and an approval; staff phone call as fallback | Broadcast to up to 3 riders, first accept wins |
| Run | Accept, arrived at shop, picked up (slide), arrived, delivered + cash (slide), cannot deliver with a reason, return to shop | Proof code or photo; in-app chat |
| Earnings | Per run and per week: fee, commission, fee cash collected, who owes whom; settlement history. Shop cash held is a separate line, never part of earnings | CSV for accountants; tips |
| Account | Name, phone, vehicle, documents status, terms, support, sign out | Language switch |
| Support | One tap to call or WhatsApp the dispatcher number; report an incident | In-app tickets |
| Business | Request a delivery (pickup = own branch, drop-off pin and note, recipient name and phone; for opted-in shops, the goods amount to collect); see status; confirm the cash handed back; cancel before pickup | Track rider on map during the run; repeat recipients |
| Admin | Review applications and documents; dispatch board; assign/unassign/cancel; incidents; pricing and commission config; ledger and settlements; audit | Reports; auto-dispatch rules; dispute workflow |

### 4.4 Principles that bind every screen

1. One primary action per state, at the bottom.
2. Money and distance are the biggest numbers.
3. Never show invented data: no fake ratings, no fake "busy zones".
4. The rider never needs the app open to be safe: nothing happens to a run without a human or a clear rule.
5. Anything that cannot be undone is a slide.

---

## 5. Rider journeys

### J1. Becoming a rider

| Step | Rider sees | System does |
| :--- | :--- | :--- |
| 1 | Welcome. Enters phone. | Pilot: checks an invite for this phone. Later: sends OTP. |
| 2 | Sets a password (first time). | Creates or reuses the `User`; creates `RiderProfile` status APPLYING. |
| 3 | Personal info: full name, birth year, city/area. | Saved as a draft. |
| 4 | Vehicle: type, plate (optional). | Decides which documents are required. |
| 5 | Documents: ID front and back, driving licence, vehicle licence. One camera screen per document. | Presigned upload to the private bucket; one row per document. |
| 6 | Working area: picks one or more areas. Payout method: Vodafone Cash, InstaPay or cash. | Saved. |
| 7 | Terms: reads, accepts. | Stores the terms version and time. |
| 8 | Submit. "Under review" screen with each document's status. | Status IN_REVIEW; staff queue. |
| 9 | Approved, rejected, or "need a clearer photo". | Staff decision with a reason; audit; ACTIVE on approval. |

### J2. A normal day

Opens app, taps "ابدأ الشغل" (online). Waits. A run arrives (J3). Finishes. Goes offline.

### J3. One delivery (happy path)

| # | Rider | System |
| :--- | :--- | :--- |
| 1 | Gets a push and sees the offer: price, distance, shop area, drop-off district, with a timer. | Staff offered the run to this one rider. The offer expires on the server. |
| 2 | Taps "اقبل المشوار" (or "ارفض", which sends the run back to staff to pick another rider). | Offer ACCEPTED, task ASSIGNED; one active task per rider enforced by the database. |
| 3 | Opens maps, rides to the shop. Taps "وصلت للمحل". | AT_PICKUP. Shop is told. |
| 4 | Slides "استلمت الطلب". | PICKED_UP. Recipient name, phone and full address now visible. |
| 5 | Rides, calls customer if needed. Taps "وصلت للعميل". | AT_DROPOFF. |
| 6 | Collects the fee in cash (and, for an opted-in shop, the goods money too), slides "اسحب لتأكيد التسليم". | DELIVERED. Ledger entries written once. Recipient data scheduled for masking. |
| 7 | Summary: net for this run. For goods cash: a "رجّع فلوس المحل" step, slide to confirm. | Request COMPLETED; shop sees "اتسلّم". Goods cash stays open in its own record until the shop confirms. |

### J3b. Goods cash for an opted-in shop

The request carries the goods amount. The rider sees it in amber as "فلوس المحل", separate from their own fee. After delivery the screen asks them to bring it back to the shop in the same shift (screen S22). The rider slides "سلّمت فلوس المحل"; the shop confirms receipt in the Business app. Until then the rider's cash cap counts it, and a late one raises an alert and blocks new offers. None of it touches the rider's earnings or the Hawaleak balance.

### J4. Network drops in the middle

Taps still work. They are queued with their own ids and sent in order when the network returns (exists today: `apps/mobile-delivery/src/store/useRiderStore.ts:153-240`). The screen says what is waiting. If the server already moved on (for example staff cancelled), the rider sees the server's state and a short note.

### J5. Customer is not there / refuses

Rider taps "مشكلة؟" at the door, picks a reason, sends. Task FAILED. The screen then asks to return the order to the shop; the rider slides "رجّعت الطلب". The shop confirms. The fee for the attempt follows the policy chosen in Q10.

### J6. Rider cannot continue (before pickup)

"مقدرش أكمّل" with a reason. Task RELEASED, request goes back to dispatch, rider is not penalised in the MVP. After pickup the rider cannot release; they report an incident and staff decide.

### J7. Shop cancels

Before pickup: allowed, the rider is told at once. After pickup: not allowed in the app; the shop contacts staff, who decide (return or continue).

### J8. Week end: settlement

Earnings tab shows gross, commission, cash collected, and one line: who owes whom. Staff record the payment made outside the app (cash, Vodafone Cash, InstaPay). The rider taps to confirm they paid or received.

### J9. Suspension

Rider sees "حسابك موقوف مؤقتًا", the reason and the support button. A run in progress is finished first (staff decide). Earnings and settlements stay visible.

---

## 6. Screen inventory and navigation

**Navigation.** Three tabs: الشغل / الأرباح / حسابي. An active run covers the whole screen with no tabs. Onboarding and review are a separate stack shown before the tabs. Navigation itself is handed to Google or Apple Maps (`apps/mobile-delivery/src/lib/maps.ts:5-23` already does this).

| ID | Screen | Tab / stack | States | Needs | MVP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| S1 | Welcome and phone | Auth | idle, sending, error, throttled | invite or OTP | Yes |
| S2 | Password (new or existing) | Auth | idle, wrong, throttled | existing login route | Yes |
| S3 | Personal info | Apply | draft, invalid | `PUT /rider/application` | Yes |
| S4 | Vehicle | Apply | draft | same | Yes |
| S5 | Document capture (x4) | Apply | idle, captured, uploading, failed, retake | presign + register | Yes |
| S6 | Area and payout | Apply | draft | same | Yes |
| S7 | Terms | Apply | unread, accepted | terms version | Yes |
| S8 | Under review | Apply | per-document status, needs info, rejected | `GET /rider/application` | Yes |
| S9 | Work home | الشغل | offline-rider, online-waiting, no network (queue), loading, error, suspended | `/rider/me` | Yes |
| S10 | Incoming offer | Overlay | open, accepting, declined, expired | offers API | Yes (one rider at a time; broadcast later) |
| S11 | Run: to pickup | Run | normal, offline | task API | Yes |
| S12 | Run: pickup confirmation | Run | normal, offline | task events | Yes |
| S13 | Run: to drop-off with cash | Run | normal, offline, cannot deliver | task events | Yes |
| S14 | Delivered summary | Run | normal | ledger | Yes |
| S15 | Incident report | Overlay | reasons, sending, queued | incident API | Yes |
| S16 | Earnings | الأرباح | week, empty, loading | earnings API | Yes |
| S17 | Settlements list | الأرباح | none, pending confirm | settlements API | Yes |
| S18 | History | الشغل (link) | list, empty | existing | Yes |
| S19 | Profile and documents | حسابي | expiring document | application API | Yes |
| S20 | Support | حسابي | | static numbers | Yes |
| S21 | Terms and privacy | حسابي | | static | Yes |
| S22 | Hand goods cash back to the shop | Run | due, handed back, waiting for the shop, overdue | cash hand-back API | Yes (opted-in shops only) |

Business app (Hawaleak Business plan consumes the contract in section 10): B1 request a delivery (with the goods amount for opted-in shops), B2 delivery status list, B3 delivery detail with cancel and "confirm cash received". Admin: A1 applications queue, A2 application detail with documents, A3 dispatch board, A4 request detail, A5 incidents, A6 pricing, A7 ledger and settlements, A8 audit.

---

## 7. UI/UX direction and design system

Summary (16 screens were mocked up during planning; they are not kept in the repo):

**Why it must be different from today.** Today's app uses the consumer beige and indigo and looks like a form. A rider is outdoors, in sun and at night, one hand, gloves, a cheap Android, weak network. The design is built around that.

**Identity.** The app stays "حواليك دليفري". "المشوار" (the run) is the name of the experience and the word for one run in the copy. It grows from the icon: a liquid teal-to-lime pin over a deep navy street grid with route arcs (`apps/mobile-delivery/assets/icon.png`). The shared family elements with the other apps: fonts, the dot-and-arc motif, the spacing scale, the copy voice, Western digits (ADR-048). Different: canvas, action colour, structure.

**The route line is the structure.** Pickup (teal dot) to drop-off (lime pin). Dashed and dim offline; breathing online; carries distance and price in an offer; fills as steps finish; in earnings each run is a short segment. It replaces stacks of bordered cards.

**Colour (exact hex, WCAG ratios computed from the values).**

| Role | Night | Day |
| :--- | :--- | :--- |
| Canvas | #0B1426 | #F3F7FB |
| Surface | #121D35 | #FFFFFF |
| Ink (body) | #F2F7FF: 17.09 on canvas, 15.58 on surface | #0B1426: 17.08 on canvas, 18.38 on surface |
| Ink 2 | #C3CFE6: 11.72 / 10.69 | #2B3852: 10.90 on canvas |
| Ink 3 (captions) | #9BABC9: 7.93 / 7.23 | #46546F: 7.07 canvas, 7.61 surface |
| Action (lime) with navy text | #BBE133: 12.20 | #B1E12D: 11.97, plus a 2 px navy edge (lime on white is 1.54) |
| Pickup teal (text) | #35E0CB: 10.12 | #005A4F: 8.15 |
| Drop-off green (text) | #BBE133: 11.12 | #285A00: 8.23 |
| Cash amber (text) | #FFB938: 9.78 | #633A00 on #FFE7B0: 8.10 |
| Danger red (text) | #FF8A80: 7.34 | #A3201A: 7.56 |

Every text pair is at least 7:1 in both schemes. The lime family (#B1E12D to #BBE133) was measured from the logo's stem. Lime is the only action colour and always carries navy text. Amber means cash to collect and nothing else. Red means incident or danger and nothing else. The route dots and line use separate fill values that are not used for text.

**Type.** Alexandria for numbers and headings (price 64-80, headline 24-26), IBM Plex Sans Arabic for text (16-18; nothing under 14). Western digits, tabular figures.

**Touch.** Primary button at least 64 high, slider 72, all other targets at least 56, gaps at least 8. Irreversible steps (picked up, delivered plus cash) are slide-to-confirm, each with a visible plain-button alternative for accessibility.

**Motion.**

| What | Duration | Reduce Motion |
| :--- | :--- | :--- |
| Route line breathing (online) | 3.2 s loop | static |
| Route fill on a step | 240 ms | instant |
| Offer enters | 220 ms | 120 ms fade |
| Offer countdown | 45 s linear | same (information) |
| Slide settle / success | 160 ms / 120 ms | no spring |
| Skeleton shimmer | 1.6 s loop | static |

**Haptics.** Light tap on buttons; medium tick at 80% of a slide; success pattern on completion; strong double pulse on a new offer; warning pulse on error.

**Low-end Android.** No map SDK in the rider app: maps are an abstract route graphic plus a hand-off to the maps app. One custom animation at a time. Image uploads resized on the phone (ADR-033). Everything works offline except sign-in, offers and photo upload.

**Voice.** Short Egyptian Arabic, imperative, no jargon, no blame. The layout uses logical properties so it mirrors; the app stays Arabic-only (ADR-048).

**In code (plan).** Add a `route` palette pair beside `madaPalettes` in `@hawaleak/tokens` with the same AA spec test, raised to 7:1 for text; the Delivery app keeps its own primitives (ADR-047).

---

## 8. Entities and relationships

### 8.1 Two models compared

| | (a) Widen `DeliveryTask` | (b) `DeliveryRequest` + `DeliveryTask` + `DeliveryOffer` |
| :--- | :--- | :--- |
| Idea | Add requester, fee, recipient and offer fields to the task | Request = what was asked and the frozen fee. Task = one rider's attempt. Offer = a time-limited invitation. |
| Re-dispatch after a rider drops | Overwrite `riderId`; the old rider vanishes except in history | New task for the next rider; the old attempt stays as a closed row |
| Two riders accept together | One column to race on, but no place to store the loser | Offers are rows; one accepted offer per request enforced by index |
| Fee and commission | Mixed with the status machine | Frozen on the request; ledger refers to it |
| Future sources (orders, customers) | More nullable columns on a row that is about execution | New `source` values; the request already has a requester |
| Returns | Awkward (a second leg on one row) | A task can end `FAILED` then `RETURNED`; or a return task later |
| Migration risk | Lowest | Low: new tables; `DeliveryTask.requestId` is nullable, old tasks stay valid |
| Code churn | Small now, large later | Medium now |

**Recommendation: (b).** The extra tables pay for themselves the first time a rider drops out, and the Business plan needs a stable object to point at. Existing admin-made tasks keep working; the admin "create test task" route creates a request and a task together.

### 8.2 Entities

```mermaid
erDiagram
  User ||--o| RiderProfile : "may be"
  RiderProfile ||--o{ RiderDocument : has
  RiderProfile ||--o{ RiderVehicle : has
  RiderProfile ||--o{ RiderServiceArea : works_in
  Area ||--o{ RiderServiceArea : covers
  RiderProfile ||--o{ RiderTermsAcceptance : accepted
  RiderProfile ||--o| RiderPayoutMethod : paid_by
  Business ||--o{ DeliveryRequest : requests
  Place ||--o{ DeliveryRequest : pickup
  User ||--o{ DeliveryRequest : "requested by"
  DeliveryRequest ||--o{ DeliveryOffer : offers
  DeliveryRequest ||--o{ DeliveryTask : attempts
  RiderProfile ||--o{ DeliveryOffer : receives
  RiderProfile ||--o{ DeliveryTask : runs
  DeliveryTask ||--o{ DeliveryStatusHistory : history
  DeliveryRequest ||--o{ DeliveryRequestEvent : events
  DeliveryTask ||--o{ RunLocation : points
  DeliveryTask ||--o{ DeliveryIncident : incidents
  DeliveryTask ||--o{ LedgerEntry : money
  RiderProfile ||--o{ LedgerEntry : money
  RiderProfile ||--o{ Settlement : settled
  Settlement ||--o{ LedgerEntry : closes
  PricingRule ||--o{ DeliveryRequest : "snapshot of"
```

| Entity | Status | Key fields | Notes |
| :--- | :--- | :--- | :--- |
| `RiderProfile` | EXISTS, extend | + `fullName`, `birthYear`, `idHash`, `idLast4`, `applicationNote`, `submittedAt`, `approvedAt`, `approvedById` | Extend `RiderStatus` with APPLYING, IN_REVIEW, NEEDS_INFO, REJECTED (additive enum values; every guard checks `ACTIVE`, `rider.guard.ts:85`). No national-ID number is stored in clear; only a keyed hash (to catch duplicates) and the last 4 digits (for support). |
| `RiderDocument` | NEW | `riderId`, `kind` (ID_FRONT, ID_BACK, LICENCE, VEHICLE_LICENCE, SELFIE optional), `objectKey`, `status` (UPLOADED, APPROVED, REJECTED, DELETED), `reviewedById`, `reviewReason`, `expiresOn`, `uploadedAt`, `deletedAt` | Same private bucket pattern; one live row per (rider, kind) |
| `RiderVehicle` | NEW | `riderId`, `type` (MOTORBIKE, BICYCLE, CAR, TUKTUK), `plateLast`, `ownedByRider` | Pilot accepts motorbike and bicycle (Q8) |
| `RiderServiceArea` | NEW | `riderId`, `areaId` | Reuses `Area` (`apps/api/prisma/schema/area.prisma:11-38`) |
| `RiderPayoutMethod` | NEW | `riderId`, `kind`, `handle` | Visible only to finance permission |
| `RiderTermsAcceptance` | NEW | `riderId`, `termsVersion`, `acceptedAt` | Append-only |
| `DeliveryRequest` | NEW | see 8.3 | The aggregate |
| `DeliveryOffer` | NEW | `requestId`, `riderId`, `round`, `status`, `offeredAt`, `expiresAt`, `respondedAt`, `acceptedBy` | MANUAL assignment also writes an ACCEPTED offer |
| `DeliveryTask` | EXISTS, extend | + `requestId` (nullable for old rows), `attempt`, `assignedAt`, `pickedUpAt`, `deliveredAt`, `releasedReason` | New status `RELEASED` (terminal for the attempt) |
| `DeliveryStatusHistory` | EXISTS | unchanged | Keep `(taskId, clientEventId)` unique |
| `DeliveryRequestEvent` | NEW | `requestId`, `from`, `to`, `actorKind` (+ BUSINESS), `actorId`, `at`, `note`, `idempotencyKey` | Request-level history |
| `RunLocation` | NEW (phase 7) | `taskId`, `riderId`, `lat`, `lng`, `accuracyM`, `recordedAt`, `receivedAt` | Only accepted while the task is active |
| `DeliveryIncident` | NEW | `taskId?`, `riderId`, `reporterKind`, `reason`, `note`, `photoKey?`, `status`, `resolvedById`, `holdUntil` | `holdUntil` blocks retention deletion |
| `PricingRule` | NEW | `areaId?`, `baseFeePiasters`, `perKmPiasters`, `minFeePiasters`, `commissionBps`, `effectiveFrom`, `createdById` | Append-only; versions, never edited |
| `LedgerEntry` | NEW | `riderId`, `taskId?`, `kind`, `amountPiasters` (signed), `settlementId?`, `createdAt`, `createdById?`, `reason?` | Append-only (8.5) |
| `CashHandback` | NEW | `taskId` (unique), `riderId`, `businessId`, `amountPiasters`, `collectedAt`, `dueBy`, `handedBackAt`, `confirmedById`, `confirmedAt`, `status` (COLLECTED, HANDED_BACK, CONFIRMED, OVERDUE, DISPUTED) | The rider-to-shop record. Not part of `LedgerEntry`; never summed into earnings or the Hawaleak balance |
| `BusinessDeliverySettings` | NEW | `businessId`, `cashHandbackEnabled`, `perRunCapPiasters`, `enabledById`, `enabledAt` | The per-shop opt-in; staff switch it on after a talk with the shop |
| `Settlement` | NEW | `riderId`, `periodStart`, `periodEnd`, `netPiasters`, `direction`, `status`, `method`, `externalRef`, `recordedById`, `paidAt`, `riderConfirmedAt` | Records a payment made outside the app |
| `OtpChallenge` | NEW (later) | `phone`, `codeHash`, `purpose`, `expiresAt`, `attempts`, `usedAt`, `provider`, `providerRef` | |
| `PushToken` | NEW (phase 5) | `userId`, `app`, `token`, `lastSeenAt` | |

### 8.3 `DeliveryRequest`

| Field | Meaning |
| :--- | :--- |
| `id`, `createdAt`, `version` | |
| `source` | `ADMIN`, `BUSINESS_MANUAL`, `BUSINESS_ORDER`, `CUSTOMER_REQUEST`. Only the first two are active at first. |
| `requesterUserId` | The person who asked (staff user, shop member, later a customer). Always set. |
| `requesterBusinessId`, `requesterPlaceId` | Set for BUSINESS_*; null for ADMIN and CUSTOMER_REQUEST. The place is the pickup branch. |
| `orderId` | Null now. Set for BUSINESS_ORDER once ordering exists. No foreign key until the table exists. |
| `idempotencyKey` | Client key; unique per requester |
| Pickup snapshot | `pickupPlaceId` (FK), `pickupLabel`, `pickupLat`, `pickupLng`, `pickupPhone` (copied, so later edits to the place do not change history) |
| Drop-off | `dropoffLabel`, `dropoffLat`, `dropoffLng`, `dropoffAddressText`, `dropoffNote` |
| Recipient (private) | `recipientName`, `recipientPhone`, `recipientMaskedAt` |
| Cargo | `description` (short), `sizeClass` (SMALL, MEDIUM, LARGE) |
| Money (piasters) | `feeGrossPiasters`, `commissionBps`, `commissionPiasters`, `pricingRuleId`, `feePayer` (`CUSTOMER_CASH`, `BUSINESS`), `goodsCashPiasters` (0 unless the shop opted in; the shop's money), `cashToCollectPiasters` (= `goodsCashPiasters` + the fee when `feePayer` is CUSTOMER_CASH; shown to the rider as two lines) |
| Status | `PENDING`, `OFFERING`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `UNFULFILLED`, `FAILED_RETURNED` |
| Timing | `expiresAt` (give up looking), `cancelledAt`, `cancelReason`, `cancelledByKind` |

The shop never types the delivery fee: the server computes it from the pricing rule and freezes it on the request. The shop does type the goods amount, but only if its settings allow it, and the server checks it against the per-run cap.

### 8.4 Database guarantees (exact)

Prisma cannot express partial indexes, so these go in the migration SQL, as the repo already does for the single active Owner (`apps/api/prisma/schema/business.prisma:67-68`). CI already checks migration drift (`.github/workflows/ci.yml:107-115`); confirm partial indexes pass it.

```sql
-- 1. One active task per rider
CREATE UNIQUE INDEX delivery_task_one_active_per_rider
  ON "DeliveryTask" ("riderId")
  WHERE "riderId" IS NOT NULL
    AND status IN ('ASSIGNED','AT_PICKUP','PICKED_UP','AT_DROPOFF');

-- 2. One live task per request
CREATE UNIQUE INDEX delivery_task_one_live_per_request
  ON "DeliveryTask" ("requestId")
  WHERE "requestId" IS NOT NULL
    AND status NOT IN ('DELIVERED','FAILED','RETURNED','CANCELLED','RELEASED');

-- 3. One accepted offer per request
CREATE UNIQUE INDEX delivery_offer_one_accepted
  ON "DeliveryOffer" ("requestId") WHERE status = 'ACCEPTED';

-- 4. One open offer per (request, rider)
CREATE UNIQUE INDEX delivery_offer_one_open_per_rider
  ON "DeliveryOffer" ("requestId","riderId") WHERE status = 'OFFERED';

-- 5. One ledger row per task and kind, for the per-task kinds
CREATE UNIQUE INDEX ledger_one_per_task_kind
  ON "LedgerEntry" ("taskId","kind")
  WHERE kind IN ('FEE_EARNED','COMMISSION','CASH_COLLECTED');

-- 6. Request idempotency
CREATE UNIQUE INDEX delivery_request_idem
  ON "DeliveryRequest" ("requesterUserId","idempotencyKey");
```

Check constraints:

| Table | Constraint |
| :--- | :--- |
| `DeliveryTask` | `status IN (active statuses) => "riderId" IS NOT NULL` |
| `DeliveryRequest` | `"feeGrossPiasters" >= 0 AND "commissionPiasters" BETWEEN 0 AND "feeGrossPiasters" AND "commissionBps" BETWEEN 0 AND 10000 AND "cashToCollectPiasters" >= "goodsCashPiasters" AND "goodsCashPiasters" >= 0` |
| `DeliveryRequest` (legal requester per source) | `(source='ADMIN' AND "requesterBusinessId" IS NULL AND "requesterPlaceId" IS NULL) OR (source IN ('BUSINESS_MANUAL','BUSINESS_ORDER') AND "requesterBusinessId" IS NOT NULL AND "requesterPlaceId" IS NOT NULL) OR (source='CUSTOMER_REQUEST' AND "requesterBusinessId" IS NULL)` ; and `source <> 'BUSINESS_ORDER' OR "orderId" IS NOT NULL` |
| `DeliveryRequest` | `"recipientMaskedAt" IS NULL OR ("recipientName" IS NULL AND "recipientPhone" IS NULL)` |
| `DeliveryOffer` | `"expiresAt" > "offeredAt"` |
| `CashHandback` | one row per task (`UNIQUE ("taskId")`); `"amountPiasters" > 0`; `status IN ('HANDED_BACK','CONFIRMED') => "handedBackAt" IS NOT NULL`; `status = 'CONFIRMED' => "confirmedById" IS NOT NULL` |
| `LedgerEntry` | sign by kind: FEE_EARNED > 0; COMMISSION <= 0; CASH_COLLECTED <= 0; others free; `kind` IN list |
| `Settlement` | `"periodEnd" > "periodStart"`; `status='PAID' => "paidAt" IS NOT NULL AND "recordedById" IS NOT NULL` |

**Pre-flight before the migration:** a query that finds any rider with more than one active task, or any ledger-less data; if it finds a row, the migration stops and a person fixes it (indexes 1 and 2 would otherwise fail on existing production data, where `RIDERS` is on).

### 8.5 Money model

- All money is an integer number of **piasters** (1 جنيه = 100). No floats anywhere.
- **Fee and commission are frozen on the request** at creation, with the rule id. Changing prices later never changes history.
- **Rounding:** commission = round half up of `fee * bps / 10000`; net = fee - commission.
- **Ledger** (`LedgerEntry`), signed from the rider's side: positive = Hawaleak owes the rider; negative = the rider owes Hawaleak.

| Kind | When | Sign |
| :--- | :--- | :--- |
| FEE_EARNED | task DELIVERED | + fee |
| COMMISSION | task DELIVERED | - commission |
| CASH_COLLECTED | task DELIVERED with cash in the rider's hand | - cash amount |
| ADJUSTMENT | staff, always with a reason | +/- |
| SETTLEMENT | a payment recorded outside the app | +/- (cancels the balance) |

- **Balance = SUM of the rider's entries.** It is computed, never stored, and it is not money the rider can withdraw: there is no wallet. A settlement row only records "X paid Y this amount by this method on this date".
- **Append-only in the database:** a trigger raises an error on UPDATE or DELETE of `LedgerEntry`, `RiderTermsAcceptance`, `PricingRule`; corrections are new ADJUSTMENT rows. (The repo keeps `AuditEvent` append-only only by convention today, discovery notes; this closes that gap for money.)
- **The key consequence of rider-collected cash:** when a customer pays the delivery fee in cash to the rider, the rider holds Hawaleak's commission. The rider owes the platform, not the other way round. Worked example (sample numbers): in a week the rider earns fees of 520 ج, commission 104 ج, and collected 380 ج in cash. Balance = 520 - 104 - 380 = **+36 ج**: Hawaleak owes the rider 36 ج, because shops paid part of the fees. If every fee were cash, the balance would be -104 ج: the rider owes 104 ج.
- **Risk control:** a rider whose negative balance passes a cap set by staff cannot go online until settled. The cap is a number the founder sets (Q2).

### 8.6 Cash options compared

Most shop orders in a small Egyptian city are paid in cash at the door, so Option A alone may leave very little to deliver. That is why B-lite is in the pilot, for shops that choose it.

| Option | What the rider does | Risk for riders | Risk for shops | Risk for Hawaleak | Build cost | The legal question |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Fee only** | Collects only the delivery fee (or nothing, if the shop pays the fee). Goods are paid to the shop by its own means. | Small sums | Orders must be prepaid or trusted | Fee and commission only | Low | Is a ledger of fee and commission, settled outside the app, outside the Central Bank rules? |
| **B-lite. Goods plus fee, goods handed straight back to the shop** (opt-in per shop) | Collects goods + fee, keeps the fee, hands the goods money to the shop itself in the same shift | Carries the shop's cash for a few hours; robbery and loss risk; capped per run and per rider | Gets its own money the same day; risk of a rider who does not come back | Never holds the money; records "collected / handed back / confirmed"; disputes land on staff to mediate | Medium: one table, three transitions, two screens, one cap check, one job | Is a rider carrying a shop's cash back to the shop, with the platform only keeping a record, a payment service or a cash-in-transit activity? Who bears a loss: shop, rider or Hawaleak (terms)? |
| B. Goods plus fee, settled through Hawaleak | Hands the goods money to Hawaleak, which pays the shop | Same as B-lite, plus waiting for the shop's payment | Paid late, must trust Hawaleak | Becomes a cash intermediary: per-shop ledgers, safe handling, insurance, probably a licence | High | Is this a regulated collection of money for others? The strongest yes of the four |
| C. Rider pays the shop at pickup | Fronts the goods money, collects from the customer | Needs a float; a refused order is their loss | Paid at once | If Hawaleak compensates, rider default risk moves to it | Medium | Lower, but the highest abuse risk |

**Recommendation for the pilot: A plus B-lite per shop, subject to the lawyer.** B-lite stays off until a lawyer has read the cash-carrying question in the legal notes and the shop has opted in. B and C are out.

**What B-lite changes:**

| Where | Change |
| :--- | :--- |
| Shop settings | `BusinessDeliverySettings.cashHandbackEnabled` plus `perRunCapPiasters`; staff switch it on |
| Request | `goodsCashPiasters`, and `cashToCollectPiasters = goods + fee-if-customer-pays`; refused with 409 `GOODS_CASH_NOT_ALLOWED` or `GOODS_CASH_OVER_CAP` |
| Offer and accept | The rider's cap is checked under the rider row lock: cash held and not yet confirmed + this run <= the rider cap, else 409 `CASH_CAP_REACHED` (the rider sees why) |
| Task | DELIVERED writes the fee ledger rows as before, and one `CashHandback` row (COLLECTED, `dueBy` = end of shift or 12 hours) |
| New transitions | COLLECTED -> HANDED_BACK (rider slides); -> CONFIRMED (shop member with `deliveries.confirm_cash`, or staff); -> OVERDUE (job); -> DISPUTED (shop says it was not received; an incident opens) |
| Ledger | Untouched. `CashHandback` is a separate table and never enters `LedgerEntry` sums. The rider's balance with Hawaleak and the rider's cash owed to a shop are two numbers on two screens |
| Rider screens | Offer and drop-off show goods and fee as two amber lines; screen S22 hands the goods back; earnings shows "فلوس محلات معاك" as its own line outside the net |
| Business app | Request form gets the goods amount (if allowed); delivery detail gets "استلمت الفلوس" to confirm |
| Safety | A rider with any OVERDUE or DISPUTED handback cannot go online or accept; per-rider cap (a number the founder sets); per-run cap per shop |
| Admin | A handback list with overdue and disputed on top; staff can confirm or open an incident; audit on every state change |

**True in every option.** No wallet, no balance a rider can withdraw, no money held by Hawaleak. The app stores only numbers and states, never funds.

### 8.7 Sign-in and one person with two roles

| Path | What the rider does | Cost to build | Needs a provider? |
| :--- | :--- | :--- | :--- |
| **Pilot: invite + password** (recommended) | Staff create an invite for a phone. The rider enters the phone and the invite code (sent by staff on WhatsApp), sets a password, and continues the application. Next sign-ins: phone + password (exists today). | S: one table or a field for the invite hash, one route, one screen. Reuses today's login and password code. | No |
| **Today (exists)** | Staff create the account and tell the rider a one-time password | Done | No |
| **OTP behind an interface** | Phone, a 6-digit code, then a password or a long session | M: `OtpChallenge`, `OtpSender` interface with a console sender and one real sender, rate limits per phone/IP/device (design exists in `docs/architecture/security-and-governance.md:65`), tests | Yes, to run for real; the interface lets us build and test first |
| Real provider (SMS or WhatsApp) | same | S to M: one adapter, secrets, cost per message, sender approval | Founder decision |

`OtpSender` interface: `send(phone, codeText, purpose): Promise<{providerRef}>`; implementations `ConsoleSender` (dev), `ManualSender` (shows the code to staff to pass on, a pilot fallback), `ProviderSender`. A flag `OTP=off|manual|provider` (default off) decides. The code is hashed, expires in 5 minutes, allows 5 tries.

**Shop owner and rider on one phone.** Remove the rule that refuses any phone that already has an account (`apps/api/src/modules/riders/admin-riders.service.ts:62-66`). A rider profile attaches to the existing `User`. Signing in as a rider uses `/rider/auth/login`, which already issues only a `delivery` token; the same password works for both roles, and the audience keeps them apart. An owner who applies as a rider proves control of the phone by signing in with their existing password. Also close the open item that rider credentials work on the owner login (`docs/plans/p7-0-rider-foundations.md:196-198`) by deciding it is fine (same person), and test that a delivery token still cannot reach business routes (`route-access.spec.ts:278-280`).

### 8.8 Documents (private by design)

- **Reuse:** the private bucket, the server-chosen key, the 5-minute signed PUT and GET, the audited view, and the retention job pattern (`evidence.service.ts:16-139`, `evidence-retention.job.ts:7-47`). **Change:** a new key prefix `rider-docs/<riderId>/<kind>/<uuid>`, content types JPEG and PNG (a PDF only if needed), and per-kind retention. The class is a sibling (`RiderDocumentStorage`), not a rewrite of `EvidenceService`.
- **Collect the minimum:** ID front and back (needed to confirm identity and age), driving licence, vehicle licence (or owner consent). Selfie only if the lawyer says it is justified (Q6). No ID number stored in clear (hash + last 4). No home address unless the lawyer says needed.
- **Who sees:** only holders of `riders.documents.view`, one document at a time; every view writes an `AuditEvent` (`rider_document.viewed`, reviewer, document, reason).
- **Retention (proposal, to confirm with the lawyer):** approved: delete the images 30 days after approval, keep status, expiry date, hash. Rejected: delete after 30 days. Never approved and abandoned: delete after 14 days. Account deletion request: delete within 30 days unless under an incident hold. Done by a daily job that follows the existing `evidence-retention` pattern, idempotent, writing a `JobRun`.
- **Expiry:** `expiresOn` is entered at review; a daily job flags documents expiring in 30 days; the rider is asked to re-upload; an expired document blocks going online (a guard check, inferred).

### 8.9 Location and recipient data

- **Location:** only while a task is in an active status; foreground first; the API refuses points for any other state (a check, tested). Visible to the business only for that business's own active request and only the last point; visible to staff with `delivery.track` and audited. Raw points are deleted after **14 days** (I recommend shorter than the 30 days the design proposes at `docs/architecture/delivery-platform.md:147-148`; a dispute adds `holdUntil`). Open: foreground-only tracking stops when the rider switches to Google or Apple Maps (the app goes to the background), so the shop would see gaps. MVP therefore has **no live map for the shop**, only step status (Q11).
- **Recipient name, phone and exact address:** visible to the assigned rider only from PICKED_UP to the end of the run (the offer shows only a district). A job masks them 48 hours after the run closes (null the fields, set `recipientMaskedAt`), unless an incident holds them. The shop keeps its own copy in its own systems.
- **Push text** never carries address, phone or amount of cash (`docs/architecture/delivery-platform.md:164-168`).

---

## 9. Lifecycle and state diagram

### 9.1 States

**Request:** PENDING → OFFERING → ACTIVE → COMPLETED. Side exits: CANCELLED, UNFULFILLED (nobody took it), FAILED_RETURNED (could not deliver, item back at the shop).

**Task (one attempt):** ASSIGNED → AT_PICKUP → PICKED_UP → AT_DROPOFF → DELIVERED. Side exits: RELEASED (attempt ended before pickup, request goes back), CANCELLED, FAILED → RETURNED. `CREATED`, `UNASSIGNABLE`, `SEARCHING_RIDER` stay in the enum for old rows; new flows use the request statuses instead.

```mermaid
stateDiagram-v2
  direction LR
  state "Request" as R {
    [*] --> PENDING: shop or staff creates
    PENDING --> OFFERING: offers sent
    OFFERING --> PENDING: all offers declined or expired (next round)
    OFFERING --> ACTIVE: one offer accepted
    PENDING --> ACTIVE: staff assigns
    ACTIVE --> PENDING: attempt released before pickup
    ACTIVE --> COMPLETED: delivered
    ACTIVE --> FAILED_RETURNED: failed, item returned
    PENDING --> UNFULFILLED: rounds or time exhausted
    OFFERING --> UNFULFILLED
    PENDING --> CANCELLED
    OFFERING --> CANCELLED
    ACTIVE --> CANCELLED: before pickup (shop) or any time (staff)
  }
```

```mermaid
stateDiagram-v2
  direction LR
  state "Task (one rider's attempt)" as T {
    [*] --> ASSIGNED: offer accepted or staff assigns
    ASSIGNED --> AT_PICKUP: rider
    AT_PICKUP --> PICKED_UP: rider (slide)
    PICKED_UP --> AT_DROPOFF: rider
    AT_DROPOFF --> DELIVERED: rider (slide, cash)
    AT_DROPOFF --> FAILED: rider with reason
    FAILED --> RETURNED: rider, shop or staff
    ASSIGNED --> RELEASED: rider, staff, or no-show rule
    AT_PICKUP --> RELEASED: rider or staff
    ASSIGNED --> CANCELLED: shop or staff
    AT_PICKUP --> CANCELLED: shop or staff
    PICKED_UP --> CANCELLED: staff only, with reason
    AT_DROPOFF --> CANCELLED: staff only, with reason
  }
```

### 9.2 Every transition

All transitions run in one database transaction that does: lock, precondition check, optimistic update on `(status, version)`, history row, audit row (for non-rider actors, and for money and review events), outbox event. "Key" is the idempotency key. A repeat with the same key returns the first result.

| # | Transition | Who | Preconditions | Side effects | Audit | Key |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Create request -> PENDING | Shop member with `deliveries.request`, or staff | Branch belongs to the business and is ACTIVE; business ACTIVE (and VERIFIED, Q9); fee computed from the rule | Request row with frozen fee; business notified "received"; dispatcher queue | `delivery_request.created` | `Idempotency-Key` header, unique per requester |
| 2 | PENDING -> OFFERING | Staff with `delivery.dispatch` (MVP: an offer to ONE chosen rider; later the system, up to 3 riders) | Rider eligible: ACTIVE, available, no active task, inside the area, document not expired, balance and cash caps under their limits | Offer created, `expiresAt` = now + 45 s (a setting); push to the rider; a staff phone call is the fallback | `delivery_offer.created` | `(requestId, riderId, round)` |
| 3 | Offer decline | Rider (always allowed, no penalty) | Offer is OFFERED and not expired | Offer DECLINED; request back to PENDING and staff are alerted to pick another rider (later: the next rider automatically) | history | offer id |
| 4 | Offer expiry | System (job every minute; and checked lazily on accept) | `expiresAt` passed | Offer EXPIRED; same as decline | `delivery_offer.expired` | offer id |
| 5 | Offer accept -> task ASSIGNED, request ACTIVE | Rider | Offer OFFERED and in time; request OFFERING; rider ACTIVE, available, no active task | Request row locked first; task created; this offer ACCEPTED; sibling offers WITHDRAWN; riders notified; shop told "rider on the way" | `delivery_task.assigned` | offer id |
| 6 | Staff override (assign without acceptance) | Staff with `delivery.dispatch` | Only after a phone call with the rider, with a required `reason` ("rider agreed by phone"); request PENDING or OFFERING; rider eligible as above | Writes an ACCEPTED offer with `acceptedBy = STAFF_OVERRIDE` (so the one-accepted-offer rule still holds) and the task; open offers WITHDRAWN; the rider is told by push | `delivery_task.assigned` with `override: true` and the reason | `(requestId, riderId, "override")` |
| 7 | ASSIGNED -> AT_PICKUP | Rider | Own task | Shop told "rider arrived" | history | `clientEventId` |
| 8 | AT_PICKUP -> PICKED_UP | Rider | Own task | Recipient details now visible to the rider; request stays ACTIVE | history | `clientEventId` |
| 9 | PICKED_UP -> AT_DROPOFF | Rider | Own task | | history | `clientEventId` |
| 10 | AT_DROPOFF -> DELIVERED | Rider | Own task | Request COMPLETED; ledger entries FEE_EARNED, COMMISSION, CASH_COLLECTED for the fee cash only (once, by the unique index); if goods cash: one `CashHandback` row COLLECTED; masking job scheduled; shop told | history + `delivery.completed` | `clientEventId` |
| 10b | Cash hand-back COLLECTED -> HANDED_BACK | Rider | Task DELIVERED; goods cash > 0 | Shop sees "waiting for you" and gets a push | `cash_handback.handed_back` | `clientEventId` |
| 10c | Cash hand-back HANDED_BACK -> CONFIRMED (or DISPUTED) | Shop member with `deliveries.confirm_cash`, or staff | Handed back | Closes the record; a dispute opens an incident; the rider's cap is freed on CONFIRMED | `cash_handback.confirmed` or `.disputed` | `(taskId, "confirm")` |
| 10d | Cash hand-back overdue | System (job) | COLLECTED and past `dueBy` | OVERDUE; the rider cannot go online or accept; staff alerted | `cash_handback.overdue` | `(taskId, "overdue")` |
| 11 | AT_DROPOFF -> FAILED (refused, absent, wrong address, unreachable) | Rider | Reason code and note | Task FAILED; request waits for the return | history; incident auto-created | `clientEventId` |
| 12 | FAILED -> RETURNED | Rider (slide), shop confirm, or staff | | Request FAILED_RETURNED; fee per policy (Q10) | history + `delivery.returned` | `clientEventId` |
| 13 | Rider release (ASSIGNED or AT_PICKUP -> RELEASED) | Rider | Before PICKED_UP; reason | Request back to PENDING; the rider is excluded from the next round; dispatcher alerted | `delivery_task.released` | `clientEventId` |
| 14 | Staff unassign / reassign | Staff with `delivery.dispatch` | Before PICKED_UP | Task RELEASED, then new offer or assign to another rider; old rider told | `delivery_task.unassigned` | `(taskId, version)` |
| 15 | Rider no-show | System | ASSIGNED and no AT_PICKUP within the limit (a setting) | MVP: dispatcher alert only. Later: auto-release | `delivery_task.no_show_flag` | `(taskId, "noshow")` |
| 16 | Shop cancels before pickup | Shop member with `deliveries.cancel` | Request not PICKED_UP | Task CANCELLED, rider told at once; compensation if the rider was already AT_PICKUP (Q10) | `delivery_request.cancelled` | `Idempotency-Key` |
| 17 | Shop cancel after pickup | Not allowed in the app | | Shop is told to call staff; staff open an incident and decide return or continue | | |
| 18 | Staff cancel (any live state) | Staff with `delivery.cancel` | Reason required | Task and request CANCELLED; rider told | `delivery_request.cancelled` | `(requestId, "cancel")` |
| 19 | Request unfulfilled | System | Rounds or time exhausted | Shop told; can re-request | `delivery_request.unfulfilled` | `(requestId, "unfulfilled")` |
| 20 | Adjustment, settlement | Staff with finance permissions | Reason; amount | LedgerEntry; settlement recorded; rider confirms | `ledger.adjusted`, `settlement.recorded` | `(settlementId)` |

**Two riders accept at the same moment.** Both requests reach the database together. Each starts a transaction and tries `SELECT ... FROM "DeliveryRequest" WHERE id = $1 FOR UPDATE`. The database lets one in and makes the other wait. The first sees the request in OFFERING, creates the task, marks its offer ACCEPTED, withdraws the others, and commits. The second then sees ACTIVE and answers **409 `OFFER_TAKEN`** with no side effects. If a bug skipped the lock, the partial unique indexes (3 and 2) would reject the second insert, and the code treats that as the same 409. **Lock order is always request first, then rider**, so two transactions can never wait on each other. A retry of the same accept by the winner (same offer id) returns the task with 200.

**Required test:** a real-Postgres integration spec (in the repo's pattern: skipped without `TEST_DATABASE_URL`, mandatory in CI through `REQUIRE_INTEGRATION_DB`, local throwaway database only; see `docs/ai/testing-policy.md` and `.github/workflows/ci.yml:117-122`) that (a) fires 10 parallel accepts from 10 riders on one request and expects exactly one 200, nine 409, one task, one accepted offer; (b) fires parallel assigns of two requests to one rider; (c) inserts directly with SQL to prove every index and check refuses a bad row even without the service; (d) repeats each case 50 times.

---

## 10. API and integration contract

Rules: additive only (ADR-034); no versioned URLs; errors are `{statusCode, error, code, message, data?}` like today (`rider-tasks.service.ts:278-286`); `RIDER_API_VERSION` goes to 2 with new types in `packages/types/src/rider.ts` (a new `delivery.ts` for the shared request types). Every list is `{items,total,page,pageSize}`; single objects are `{data}`. Money fields are integers named `...Piasters`. Times are ISO 8601 UTC.

### 10.1 Business contract (stand-alone; the Hawaleak Business plan consumes this)

Auth: a normal business-audience token. Route scope `/businesses/:businessId/...`; wrong business or branch is 404, not 403 (`docs/architecture/identity-access.md:72-75`). New business permissions in the existing map (`apps/api/src/modules/business/business-permissions.ts:7-56`): `deliveries.view` (all roles), `deliveries.request`, `deliveries.cancel` and `deliveries.confirm_cash` (OWNER, ADMIN, BRANCH_MANAGER, STAFF; branch-limited roles keep their limit). They sit beside the unused `orders.handle` instead of reusing it, because "handle orders" and "ask a courier" are different rights.

| Method | Path | Notes |
| :--- | :--- | :--- |
| GET | `/businesses/:businessId/deliveries/quote?placeId=&dropoffLat=&dropoffLng=` | Fee preview: `{feeGrossPiasters, distanceKmStraightLine, pricingRuleId}`. Distance is straight-line and labelled so (ADR-050). |
| POST | `/businesses/:businessId/deliveries` | Header `Idempotency-Key` required. Creates a request. |
| GET | `/businesses/:businessId/deliveries` | Filters `status`, `placeId`, `from`, `to`, page |
| GET | `/businesses/:businessId/deliveries/:id` | Status, rider first name and vehicle type once assigned, timeline. No rider phone in the MVP; staff relay. |
| POST | `/businesses/:businessId/deliveries/:id/cancel` | `{reason}`; 409 `CANNOT_CANCEL_AFTER_PICKUP` |
| POST | `/businesses/:businessId/deliveries/:id/confirm-return` | After FAILED |
| POST | `/businesses/:businessId/deliveries/:id/confirm-cash` | Shop confirms the goods money was handed back; idempotent; 409 if not yet handed back |
| GET | `/businesses/:businessId/deliveries/:id/track` | Phase 7. Last known point only while ACTIVE. |

Create request body and response:

```json
POST /businesses/b_123/deliveries
Idempotency-Key: 6f1c0d3e-...

{
  "placeId": "p_456",
  "dropoff": { "label": "عمارة 12، شارع النصر", "lat": 30.7301, "lng": 31.7862, "note": "الدور 3" },
  "recipient": { "name": "أحمد", "phone": "01012345678" },
  "cargo": { "description": "طلب أكل، كيسين", "sizeClass": "SMALL" },
  "feePayer": "CUSTOMER_CASH",
  "goodsCashPiasters": 12000
}

201
{
  "data": {
    "id": "dr_789",
    "source": "BUSINESS_MANUAL",
    "status": "PENDING",
    "feeGrossPiasters": 3500,
    "goodsCashPiasters": 12000,
    "cashToCollectPiasters": 15500,
    "pricingRuleId": "pr_3",
    "createdAt": "2026-12-20T09:41:00Z",
    "version": 0
  }
}
```

Errors: 400 invalid body; 404 branch not yours; 409 `BRANCH_NOT_ACTIVE`, `BUSINESS_NOT_VERIFIED`, `DUPLICATE_REQUEST` (same key, different body); 409 `PHARMACY_NOT_DELIVERABLE` (the branch is a pharmacy; ADR-042); 409 `GOODS_CASH_NOT_ALLOWED` (shop has not opted in) and `GOODS_CASH_OVER_CAP`; 422 `OUTSIDE_SERVICE_AREA`; 429 throttled. The same key and body returns the first response with 200.

**Events** (in-process outbox, ADR-044): `delivery.request.created`, `.offered`, `.assigned`, `.picked_up`, `.completed`, `.cancelled`, `.unfulfilled`, `.returned`, `.cash_handed_back`, `.cash_confirmed`. The Business app polls `GET .../deliveries` while open and receives a push on changes (phase 5). Payloads carry ids, status and times, never recipient data.

**Future sources** use the same shape. `BUSINESS_ORDER` adds `orderId`; `CUSTOMER_REQUEST` is created by a customer-audience token with `requesterUserId` set and no business. Nothing about rider routes changes.

### 10.2 Rider contract

All behind `RIDERS` and `RiderGuard` as today. New ones in bold.

| Method | Path | Notes |
| :--- | :--- | :--- |
| POST | `/rider/auth/login`, `/rider/auth/password`, `GET /rider/me`, `PUT /rider/me/availability`, `GET /rider/tasks/active`, `GET /rider/tasks/:id`, `GET /rider/history`, `POST /rider/tasks/:id/events` | exist (`rider-tasks.controller.ts:23-55`) |
| POST | **`/rider/auth/invite`** | `{phone, inviteCode, newPassword}`; creates or attaches the profile (APPLYING) and a session |
| POST | **`/rider/auth/otp/request`**, **`/rider/auth/otp/verify`** | Behind `OTP` flag, phase later |
| GET, PUT | **`/rider/application`** | Draft: personal info, vehicle, areas, payout |
| POST | **`/rider/application/documents/presign`** | `{kind, sizeBytes, contentType}` -> `{uploadUrl, key, expiresIn}` |
| POST | **`/rider/application/documents`** | `{kind, key}`; the server checks the key prefix and reads the head bytes |
| POST | **`/rider/application/terms`**, **`/rider/application/submit`** | |
| GET | **`/rider/offers`**, POST **`/rider/offers/:id/accept`**, **`/rider/offers/:id/decline`** | 409 `OFFER_TAKEN`, `OFFER_EXPIRED`, `RIDER_BUSY` |
| POST | **`/rider/tasks/:id/cash-handback`** | `{clientEventId}`; the rider says the goods money was handed to the shop |
| POST | **`/rider/tasks/:id/release`** | `{reason, clientEventId}` before pickup |
| POST | **`/rider/tasks/:id/incidents`** | `{reason, note?, clientEventId}` |
| POST | **`/rider/tasks/:id/location`** | `[{lat,lng,accuracyM,recordedAt}]` max 20; 409 if the task is not active |
| GET | **`/rider/earnings?from=&to=`**, **`/rider/settlements`**, POST **`/rider/settlements/:id/confirm`** | |
| POST, DELETE | **`/rider/devices`** | Push token |
| `RiderTaskView` | extended | + `request` {fee, cash to collect}; `recipient` only from PICKED_UP to closed; `allowedNext` extended with `RELEASE` and `RETURNED` |

New event types in `RIDER_EVENT_TYPES`: `RETURNED` (from FAILED). The existing queue and idempotency need no change.

### 10.3 Platform (admin) contract

| Method | Path | Permission |
| :--- | :--- | :--- |
| GET | `/platform/riders/applications`, `/:id` | `riders.review` |
| GET | `/platform/riders/:id/documents/:docId/view` | `riders.documents.view` (audited signed link) |
| POST | `/platform/riders/:id/approve`, `/reject`, `/request-info` | `riders.review` |
| POST | `/platform/riders/:id/suspend`, `/activate`, `/reset-password`, `POST /platform/riders/invites` | `riders.manage` (exists) |
| GET | `/platform/delivery/board` | `delivery.dispatch` |
| GET, POST | `/platform/delivery/requests`, `/:id/offer`, `/:id/assign`, `/:id/unassign`, `/:id/cancel` | `delivery.dispatch`, `delivery.cancel` |
| GET, POST | `/platform/delivery/incidents`, `/:id/resolve` | `delivery.incidents` |
| GET, POST | `/platform/delivery/pricing` | `delivery.pricing` (POST appends a new version) |
| GET | `/platform/delivery/ledger`, `/ledger/export` | `delivery.finance.view` |
| GET, POST, PUT | `/platform/delivery/cash-handbacks`, `/:id/confirm`, `/:id/dispute`; `PUT /platform/businesses/:id/delivery-settings` | `delivery.finance.settle` |
| POST | `/platform/delivery/adjustments`, `/settlements`, `/settlements/:id/record-payment` | `delivery.finance.settle` |
| GET | `/platform/delivery/tasks/:id/track` | `delivery.track` (audited) |
| GET | `/platform/audit?entityType=&entityId=` | `audit.read` |

---

## 11. Security and authorization

**Audiences.** A `delivery` token reaches only `/rider/*` and the shared session routes (`docs/ai/security-policy.md:36-43`). An applicant (profile not yet ACTIVE) gets a narrower guard: it may reach only `/rider/application*`, `/rider/me`, and the password change. ACTIVE-only routes stay behind the existing `RiderGuard`.

**New platform permissions** (added to `PLATFORM_PERMISSIONS` and `ADMIN_AUDIENCE_ONLY`, `permissions.ts:9-102`):

| Permission | Holds | Why separate |
| :--- | :--- | :--- |
| `riders.review` | reviewer | decide applications without full admin |
| `riders.documents.view` | reviewer | the most sensitive read; every use audited |
| `riders.manage` | admin | exists |
| `delivery.dispatch` | dispatcher | assign, unassign, offers |
| `delivery.cancel` | dispatcher | |
| `delivery.incidents` | dispatcher, support | |
| `delivery.pricing` | admin | pricing and commission |
| `delivery.finance.view` / `.settle` | finance | ledger read / record payments and adjustments |
| `delivery.track` | dispatcher | location reads |
| `audit.read` | admin | |

Roles (`RIDER_REVIEWER`, `DISPATCHER`, `FINANCE`) are created only when a real person holds one (ADR-041). Until then ADMIN holds all of them. MFA stays required for these once `MFA_REQUIRED=on` (`permissions.ts:126-128`).

**Rules that must hold (each has a test in section 14):**
1. A rider sees only their own tasks and offers; others are 404.
2. A shop sees only its own requests; another business's id is 404.
3. Document images are readable only by `riders.documents.view` through a 5-minute signed link, and each read is audited. No document URL is ever returned to the rider after upload.
4. Recipient data is returned to a rider only for a task in PICKED_UP or AT_DROPOFF, and only for that rider.
5. Location is accepted only for an active task, and read only by the shop on that task or by staff with `delivery.track`.
6. The ledger cannot be updated or deleted; the commission and fee on a request cannot change after creation.
7. A suspended or expired-document rider cannot go online or accept; their open offers are withdrawn.
8. Rate limits on invite use, OTP, offers accept, events, location.
9. Error reports are scrubbed (`@hawaleak/utils scrubEvent`) and never contain document keys or phone numbers.
10. The one-time passwords and invite codes are shown once and stored only as hashes (existing practice, `admin-riders.service.ts:21-26`).

**Data protection.** Law 151/2020 and its regulations (compliance date about 1 Nov 2026 per the legal notes) mean: privacy page, explicit consent text in the app at the camera step and at the location prompt, minimum collection, retention jobs, deletion on request, and a possible licence from the data protection centre. These are design inputs now, not a later polish.

---

## 12. MVP vs post-MVP

**MVP (5 to 10 riders, a handful of shops, one small city):**

| In | Why |
| :--- | :--- |
| Phase 0 prerequisites and the new ADRs | Nothing safe without them |
| `DeliveryRequest`, `DeliveryTask` link, `DeliveryOffer` (an offer to one chosen rider, with accept, decline and expiry), the database guarantees, the real-Postgres test | The base everything sits on |
| Shop requests a delivery in the Business app (B1-B3) | The founder's first source |
| Staff dispatch board: offer to one rider, unassign, cancel, and a logged override after a phone call | Independent riders must be able to decline; a person still picks who gets the offer |
| Push for a new offer, a cancellation and an approval (staff phone call as fallback) | A rider with the phone in a pocket would otherwise miss every job |
| B-lite goods cash hand-back for opted-in shops, with caps (subject to the lawyer) | Most shop orders in a small city are paid in cash at the door |
| Rider app redesign (S9, S11-S15, S16-S21) on the new contract | The product people see |
| Invite + password onboarding with documents and staff review (S1-S8; A1-A2) | Vetting is the point of the pilot |
| Ledger, earnings screen, weekly settlement record | Riders trust the app only if the money is clear |
| Incident report; return to shop; rider release | Real days have problems |
| One native build with camera, notifications and location modules compiled in | One store build, not three |

**Leave out, on purpose:**

| Out | Reason |
| :--- | :--- |
| Automatic dispatch and ranking | Five riders can be dispatched by a person |
| Broadcast offers to several riders and the accept race | Phase 8; the MVP offers to one rider at a time. The concurrency tests still run in phase 1 |
| Live location and the shop's map | Foreground-only tracking breaks when navigation opens (8.9); a legal topic |
| Proof photo or code | Costs storage and privacy; add if disputes show the need |
| Customer requests and order-sourced requests | Modelled, not built |
| OTP with a provider | No provider chosen |
| Selfie | Needs a lawyer's yes |
| Goods cash settled through Hawaleak (B) or fronted by the rider (C) | Legal and risk. B-lite is in |
| Wallets, balances to withdraw, tips, bonuses, ratings, badges, points | Out of scope by founder direction and good sense |
| In-app chat or tickets | WhatsApp is enough |
| Multi-city, English UI | Pilot is one city; ADR-048 Arabic-only |
| Business web dashboard | ADR-037, later |
| Reports beyond the ledger export | Later |

---

## 13. Phases and dependencies

Sizes: S small, M medium, L large. No calendar estimates. Order is by dependency.

| Phase | What | Size | Depends on | Output you can check |
| :--- | :--- | :--- | :--- | :--- |
| **0. Prerequisites and decisions** | (a) per-app minimum version: header `X-App-Version: <app>/<native>+<build>` and `MIN_APP_JS_BUILD_DELIVERY/_BUSINESS/_CONSUMER`; the old header keeps meaning consumer (`docs/architecture/mobile-ecosystem.md:125-128`); (b) CI jobs and typecheck for `mobile-delivery` and `mobile-business` (none today, `.github/workflows/ci.yml:127-154`); (c) an OTA script and `ota-builds.json` for Delivery; (d) fix the documents (`context.md:29`, one-app text, ADR index, delivery README, admin plans page) and write the new ADRs (approved 2026-12-16); (e) confirm production `RIDERS=on` has no real riders, and pre-flight query for the new indexes; (f) a real-Postgres delivery test harness | M | Founder approval (given 2026-12-16) | Raising the consumer minimum no longer locks riders; CI runs delivery tests |
| **1. Request core and guarantees** | Tables, indexes, checks, triggers; request create/unassign/cancel; offers to one rider with accept, decline, server-side expiry (a minute job plus a lazy check on accept) and the logged staff override; history and audit; the concurrency tests (the accept race and parallel assigns); admin board v1 | L | 0 | The concurrency spec passes in CI |
| **2. Native build and push** | One Delivery build with camera, notifications and location modules compiled in (location features arrive later by OTA); icon and splash; store entry; TestFlight and Play internal. In the same phase: `PushToken`, the Expo push sender (ADR-029), pushes for a new offer, a cancellation and an approval, with no personal data in the text | L | 0; offers from 1 | A phone in a pocket buzzes for an offer; an installable build on a cheap Android and an iPhone |
| **3. Rider app redesign** | New identity, tokens, route-line components, slide-to-confirm, the run screens, earnings shell, offline states, on the new contract | L | 1 (contract), can start on mocks | The designed screens exist in the app |
| **4. Business requests** | `deliveries.*` permissions (including `confirm_cash`), the API routes, the Business app screens B1-B3 with the goods amount and "confirm cash received" for opted-in shops (the Business plan consumes section 10.1) | M | 1 | A shop creates a request; staff offer it; the rider accepts and delivers |
| **5. Rider onboarding and review** | Invite flow, application API, document storage and retention job, applicant guard, admin queue and viewer, terms, expiry | L | 1, 2 | A new rider is approved from documents only |
| **6. Money and cash hand-back** | Pricing rules, fee freeze, ledger and trigger, earnings API and screens, settlements record and confirm, balance cap; `CashHandback`, shop opt-in settings, caps under the rider lock, hand-back and confirm transitions, overdue job, screen S22 and the shop confirm | L | 1, 4; accountant and lawyer answers (legal notes, cash and tax). B-lite stays off until the lawyer says yes | The weekly numbers match by hand; a goods-cash run is handed back and confirmed with the ledger untouched |
| **7. Incidents, returns, no-show** | Incident flow, return leg, release, no-show alert, admin screens | M | 1, 3 | A failed delivery is closed with fee and return recorded |
| **8. Broadcast offers** | Offers to up to 3 riders at once, first accept wins (the race is already tested in phase 1, now exercised by the product), automatic next-rider, ranking rules | M | 1, 2 | 10 simultaneous accepts through the API: one winner |
| **9. Location** | Foreground location while active, retention, shop and staff views | M | 2; legal answer; decision on the maps hand-off gap (Q11) | Points stop when the run ends |
| **10. Later** | OTP provider, proof, customer and order sources, reports | - | pilot results | |

MVP = phases 0 to 7. Phases 8 and 9 are the first things to add once the pilot shows what hurts.

---

## 14. Testing and acceptance criteria

Testing rules from `docs/ai/testing-policy.md` apply: Jest v29, mocked unit tests for logic, real-Postgres integration for anything that depends on database behaviour. Every user-facing string in the app is in Arabic in one file, as today.

| Layer | Tests |
| :--- | :--- |
| Database (real Postgres, mandatory in CI) | 10 parallel accepts, exactly one wins; parallel assigns to one rider; direct inserts violating each index and check are refused; ledger UPDATE/DELETE refused by the trigger; migration applies on a copy of production data and the drift check is clean; idempotent create returns the first result |
| API unit | Every transition in section 9.2, valid and invalid; preconditions; wrong rider 404; wrong business 404; wrong audience 401 (extend `route-access.spec.ts`); applicant guard; permission map row by row; DTOs; error codes |
| Money | Commission rounding table; ledger sums for the three cash cases; fee frozen after a rule change; settlement closes the balance; negative-balance cap blocks going online |
| Privacy | A rider cannot read recipient data before pickup or after masking; masking job idempotent; document view writes an audit row; retention job deletes and is safe to re-run; location refused for inactive tasks |
| App (jest-expo) | Offline queue (existing 11 tests) plus new events RELEASE and RETURNED; slide and its button alternative; each screen state; the route line in dashed, breathing and filled states; no colour literals test (existing); contrast test of the new palettes at 7:1 |
| Cash hand-back | Goods cash refused unless the shop opted in; over-cap request refused; rider cap checked under the lock (parallel accepts cannot exceed it); COLLECTED -> HANDED_BACK -> CONFIRMED and DISPUTED; overdue job blocks going online; the hand-back never appears in any `LedgerEntry` sum or the earnings API; a second confirm is idempotent |
| Offers | Decline sends the run back to staff with no penalty; an expired offer cannot be accepted even before the job runs; staff override needs a reason and is flagged in history and audit; push text has no personal data |
| Business app | Create with the same key twice gives one request; cancel after pickup is refused with the right message; another business's request id is 404 |
| Manual on device | Cheap Android and an iPhone, both schemes, bright light and dark; airplane mode mid-run; kill the app mid-run; double tap on every slide; screen reader on the slide alternative; Reduce Motion on |
| Security review | Run the repo's security review before each release phase (`docs/architecture/security-and-governance.md:157-158`) |

**Acceptance for the pilot (end to end, on staging then production with the flag on):**
1. An invited rider applies from the phone, uploads four documents, accepts the terms. Staff review and approve. The rider signs in and goes online.
2. A shop member creates a request with an idempotency key. Pressing twice makes one request. Staff offer it to one rider, who gets a push; the first rider declines, staff offer it to a second, who accepts.
3. The rider rides the full path with the phone offline for one step. The queue syncs. The shop sees each status.
4. Delivered: the ledger has exactly three rows for the task. The earnings screen matches by hand.
5. A failed delivery returns to the shop and is closed with a reason.
6. Staff reassign a task before pickup; the first rider is told and the second finishes it. History shows both attempts.
7. A suspended rider is out on the next request. A rider with an expired document cannot go online.
8. The consumer app minimum can be raised without affecting Delivery.
9. Recipient data is gone from the rider and request 48 hours after closing.
10. Another rider and another business get 404 on every id.
11. For an opted-in shop, a rider collects goods plus fee, hands the goods money to the shop, and the shop confirms. The rider's earnings and Hawaleak balance did not change by the goods amount.
12. A staff override after a phone call is possible and shows as an override in history.

---

## 15. Open, to decide at their step

**Decided on 2026-12-16 (founder):** the plan of record and the ADR changes (old Q1). Recorded in [ADR-056](../decisions/ADR-056.md) (requests start from businesses, riders are independent, a chosen rider accepts or declines), [ADR-057](../decisions/ADR-057.md) (logo palettes) and [ADR-060](../decisions/ADR-060.md) (order of work, exception to the P4/P7 pause). The docs listed in phase 0(d) were corrected in the same change.

**Still open.** These are not decided and have no ADR yet. Each is decided at the step that needs it, and each then gets its own ADR if it changes a rule. Option 1 is the recommendation unless marked.

| Open topic | Where it lands |
| :--- | :--- |
| Money model: integer piasters, append-only ledger, no wallet, settlements outside the app, commission allowed (amends the "no delivery commissions" line in `docs/product/roadmap.md`). Q2 to Q4 and Q10 below feed it. | Phase 6 |
| Rider documents: kinds, who sees them, retention (Q6 to Q8) | Phase 5 |
| OTP provider and sign-in path (Q5) | Phase 5, later |
| Business plans and entitlements (Business plan, section 11) | Business M4 |
| Rider employment wording and the legal checks on cash and data (a lawyer, before the pilot) | Before phase 1 goes live |

| # | Question | Options and what each causes | Recommendation | Blocks |
| :--- | :--- | :--- | :--- | :--- |
| Q2 | How does cash work in the pilot? | (1) A plus B-lite per opted-in shop, with a cash cap per run and per rider (see 8.6). (2) A only: safest, but may leave little to deliver. (3) B (through Hawaleak) or C (rider fronts the money): more legal and abuse risk. Also set the numbers: per-run cap, per-rider cap, and the balance cap that stops a rider who owes commission. | 1, subject to the lawyer; B-lite off until then | No (fields exist); blocks phase 6 |
| Q3 | Who pays the delivery fee? | (1) The shop chooses per request, default customer in cash (rider then owes commission). (2) Always the shop, settled with Hawaleak weekly. (3) Always the customer. | 1 | No; blocks phase 6 |
| Q4 | What commission, and from when? | (1) 0% in the pilot, mechanism on. (2) A percentage from day one. (3) A flat amount per run. | 1 until the accountant session | No; blocks phase 6 |
| Q5 | How do riders sign in during the pilot? | (1) Invite + password: no provider, small build. (2) OTP by SMS or WhatsApp: needs a provider and a cost per message. (3) Admin-created accounts only: no self-service. | 1, with OTP built behind an interface | No; blocks phase 5 |
| Q6 | Do we collect a selfie? | (1) No: ID, licence and meeting in person for the first riders. (2) Yes: stronger identity, but biometric-style data and more legal weight. | 1 unless the lawyer says otherwise | No; blocks phase 5 |
| Q7 | How long do we keep document images? | (1) Delete 30 days after approval; keep status, expiry and a hash. (2) Keep while the rider is active. (3) Delete at approval. | 1 | No; blocks phase 5 |
| Q8 | Which vehicles in the pilot? | (1) Motorbike and bicycle. (2) Add cars. (3) Add tuk-tuks (licensing is unclear, legal notes). | 1 | No; blocks phase 5 |
| Q9 | Must a shop be verified to request riders? | (1) Yes, `Business.verification = VERIFIED`. (2) Any active business. | 1 | No; blocks phase 4 |
| Q10 | What is paid for a failed delivery or a late cancel? | (1) The rider gets the full fee if they waited and called; the shop pays. (2) Half fee. (3) Nothing. Also: compensation when the shop cancels after the rider arrived. | 1 for a failed delivery with a recorded attempt; a small fixed amount for a late cancel | No; blocks phase 7 |
| Q11 | Live tracking in the MVP? | (1) No: status steps only; avoids the foreground-only gap when maps opens, and the legal load. (2) Yes, foreground only: gaps while navigating. (3) Yes with background location: store review, battery, permission text, legal. | 1 | No; phase 9 |
| Q12 | After single-rider offers work, do we broadcast? | (1) Offer to up to 3 nearby riders, first accept wins. (2) Keep one at a time. | 1, when staff say it is too slow | No; phase 8 |

**Minor and optional (not counted above): the app name.** The registered store name is "Hawaleak Delivery" and the app shows "حواليك دليفري" (`docs/plans/p4-0-app-scaffolds.md:58`). Recommendation: keep that name. المشوار is the name of the experience and the word for one run, used in copy ("مشوار جديد"), not a new app name. Changing the store name later is possible but costs a store review and a note in the ADR.

**Decisions already settled by approved ADRs, not asked again:** one API and database with modules (ADR-044); audiences per app and revocable sessions (ADR-045); permission-based platform roles (ADR-041); the separate Business app (ADR-036) and three independent apps (ADR-047); payments are not processed by Hawaleak and pay is tracked in the app and paid outside (ADR-020 precedent); push via Expo (ADR-029); in-process jobs (ADR-028); additive API and a version gate (ADR-034); PostGIS and straight-line distances (ADR-050); no external map data (ADR-055); the Mada identity and Arabic-only (ADR-048); no medicine orders (ADR-042 and ADR-040).
