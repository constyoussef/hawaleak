# Hawaleak Business: the plan

Status: **Approved direction 2026-12-16** (founder). Open questions are listed at the end, under "Open, to decide at their step". Decisions: [ADR-057](../decisions/ADR-057.md) (colours from the logo), [ADR-058](../decisions/ADR-058.md) (category worlds), [ADR-059](../decisions/ADR-059.md) (catalog for restaurants and cafés), [ADR-060](../decisions/ADR-060.md) (order of work). Repo paths are relative to the repo root. Citations like `file:line` were checked against `origin/dev` on 2026-12-16; re-check before building. The mobile designs and the clickable web-dashboard prototype made during planning are not kept in the repo; the screen names below are the contract for them.

Tags used on every feature: **MVP** (first release), **V1** (next), **Future** (not planned yet).

---

## The short version

1. **Build the shop front, not a settings app.** The home of the Business app becomes a live picture of the shop: a lit or dimmed sign, one big open/closed switch, what customers see (every fact tappable), the few things that need the owner, and yesterday's real numbers. Today's home is a list of branches.
2. **One catalog model for every category.** Menu, retail products and services are one set of tables (item, variants, option groups, per-branch listing). Categories decide which modules a shop gets and what they are called. A new category needs no code.
3. **Plans are data, enforced in the API.** Free, Professional, Premium are rows of limits and flags. No prices, no payment. Pilot shops get a free founding grant. Nothing the customer needs is ever paid.
4. **Smallest honest MVP.** Shop front, existing branch editing, team (fixed), the catalog from BL4 extended a little, a plan engine, and yesterday's numbers from the usage data that exists. Plus registering a shop and requesting a rider with a few push messages. No orders, no inquiries, no reports in the MVP.
5. **Register, then ride.** The Business MVP includes registering a shop (find it or add it, prove it, wait for review) so owner mode can finally leave the consumer app, and it includes requesting a rider, because Delivery is the first priority and its MVP needs shops to ask for riders.
6. **Milestone 0 first.** Five small fixes that today can break users: per-app minimum version, CI for Business, wrong docs, owner-mode parity list, and `GET /me/businesses` carrying category and capabilities.

The open questions are in section 15. Decided on 2026-12-16: the Business palette from its own logo (ADR-057), the catalog for restaurants and cafés (ADR-059). Orders stay out of the MVP.

---

## 1. Architecture overview

| Part | State today |
| :--- | :--- |
| API | NestJS modular monolith, one PostgreSQL. Modules: area, auth, buildings, business, categories, changes, claims, crowd, doctors, health, jobs, location, owner, places, plan, riders, targets, transfers, uploads, usage, users. |
| Business app | `apps/mobile-business`, a real app (sign-in, switcher, branch hub, team, profile), `JS_BUILD` 4 (`apps/mobile-business/src/lib/appVersion.ts:7`). Only the Catalog tab is a placeholder (`app/(app)/catalog.tsx`). |
| Consumer app | `apps/mobile`, owner mode still the only place to claim, add a business, sign up, answer a transfer. |
| Delivery app | `apps/mobile-delivery`, rider foundation. Another planner owns it. |
| Web | `apps/web/admin` (staff only) and `apps/web/landing`. The old owner dashboard is gone (commit `f2cf9a9`). |
| Data | `Business` is thin (names, category, status; `business.prisma:36-65`). `Place` is the listing and the branch. No catalog, orders, plans, push tokens. Unused tables `MenuItem`, `Appointment`, `Product`. |
| Auth | Audiences `app, admin, business, delivery` (`client-context.ts:12`); `business` equals `app` in power. No `dashboard` audience. Business roles: OWNER, ADMIN, BRANCH_MANAGER, EDITOR, STAFF, VIEWER, fixed in `business-permissions.ts:39-56`. `catalog.edit`, `orders.handle`, `branches.add` exist but no route enforces them. |
| Version gate | One global minimum for all apps (`app-version.middleware.ts:28-48`). |

Target shape (no new services; ADR-044 stands):

```
Business app (mobile)  ─┐
Business dashboard (web, apps/web/business, audience "dashboard") ─┼─►  one API  ─►  PostgreSQL
Admin (web, staff only) ─┘        modules: business, catalog (new), capabilities (new),
Consumer app ─────────────────────        entitlements (new), insights (new), delivery-requests (Delivery plan)
```

The admin and the dashboard are separate apps with separate sign-in, audience and navigation (ADR-037, founder's request). They share only `@hawaleak/ui`, `@hawaleak/tokens`, `@hawaleak/types`, `@hawaleak/api-client`.

## 2. Business app audit

| Screen | Status | Verdict |
| :--- | :--- | :--- |
| Sign-in, invite code | Works, tested | Keep. No sign-up, no reset, no support number. |
| Home | List of branches with open/closed pill | Replace with the shop front (section 6). |
| Branches tab | Same list as Home | Remove as a tab; branches live under المحل. |
| Branch hub (status, hours, contact, photos, details, doctors) | Works, tested | Keep, re-skin; add landmark and access notes (owner mode has them, Business lacks them, `owner/[id]/details.tsx:34-38`). |
| Catalog tab | Placeholder "قريباً" | Real in M3. |
| Team | Works (list, invite, role, remove, stale handling) | Keep. STAFF and VIEWER see no branches today; fix. |
| Account | Business profile edit, hide, archive, leave; theme (not saved) | Keep; theme must persist; move plan here. |

Not shown anywhere in the app: business verification, DRAFT or SUSPENDED state, branch status, location state. 90 tests exist; CI does not run them. Hard-coded RTL (`theme/tokens.ts:52-57`, `ui/TextField.tsx:23`). No push, no analytics, no skeletons, no animation.

## 3. Design system audit

| Point | Finding |
| :--- | :--- |
| Mobile palette | All three mobile apps use Mada (indigo, beige). Business borrows the consumer look; its icon is royal blue, cyan and gold on near-black navy. |
| Web palette | Quiet Heritage (red `#A3202A`). A dashboard on today's `@hawaleak/ui` would not match the Business app or its icon. |
| Kits | Consumer 27 components; Business 11; Delivery 7; web `@hawaleak/ui` 22. Five basic components are copied three times with differences (allowed by ADR-047). |
| Languages | Web ar/en; mobile Arabic only by ADR-048 and the BL plan (Q4). |
| Accessibility | Token contrast is tested for the shared palettes; Business has no tests of its own; `SegmentedControl` is 40 high (rule is 44). |
| Category identity | None in Business (no tint, no icon). Consumer has Ember for restaurants only. |

---

## 4. Product requirements and MVP

### 4.1 The job

A shop owner in a small city, on a phone, between customers, not technical. The app earns its place in under a minute a day. The home answers one question: **«محلك ماشي إزاي، وإيه اللي محتاج منك دلوقتي؟»**

### 4.2 What the numbers can honestly say

The only things the system records per place today (`usage.prisma:4-12,53-68`): **views** (PLACE_VIEW), **calls**, **WhatsApp taps**, **directions taps**, plus app opens. Daily totals per place are kept forever; raw events 90 days (so by-hour charts reach back 90 days). Saves exist only as a running total on the place (`saveCount`), not per day. Searches are stored without any place (`UsageSearch`), so "searches that found you" **needs new events**. Staff and owner tokens are not counted. Phones that opt out send nothing, so every number is a floor. The app must say so in one quiet line .

| Metric | Exists today | Needs new work |
| :--- | :-: | :--- |
| Views, calls, WhatsApp, directions per day | yes | a business-scoped read route (none exists; `usage.view` is admin only) |
| Unique phones per day | yes (`uniqueInstalls`) | same route |
| By hour, last 90 days | yes (raw events) | same route |
| Saves per day | no | new event |
| Searches that showed the shop | no | new event (without install id) |
| Orders, inquiries, delivery counts | no | the modules themselves |

### 4.3 Feature list with tags and where it lives

"Mobile" = do it now. "Web" = build and review.

| Feature | Tag | Mobile | Web | Why there |
| :--- | :-: | :-: | :-: | :--- |
| **Register a shop**: find it, or add it; prove it (card, or shop photo plus phone check); see under review, more info needed, rejected; then the shop front | MVP | yes | status only | founder's first scope item; today it exists only in consumer owner mode. Reuses the P2 claim, draft and transfer APIs and the `ONLINE_CLAIMS` flag |
| Answer a transfer, add a second shop to the account | MVP | yes | yes | also only in owner mode today |
| Sign-in, invite code, business switcher | MVP | yes | yes | needed on both |
| Shop front (open/closed, customer preview, needs, yesterday) | MVP | yes | yes (النهارده) | the daily question |
| Open/closed override, hours, contact, photos, landmark | MVP | yes | yes (الواجهة) | exists; hours editing is easier on web but must work on the phone |
| Business status shown (verification, draft, suspended, hidden) | MVP | yes | yes | owners are confused today |
| Team: invite, roles, remove | MVP | yes | yes (الفريق) | exists |
| STAFF and VIEWER see their branches | MVP | yes | yes | bug-level gap |
| Yesterday and 7 days (4 real numbers) | MVP | yes | yes | owner promise (ADR-007) |
| Plan screen: limits and usage, read only; founding grant given by staff | **MVP** | yes | yes (الباقة) | the engine must exist before the catalog, so limits are never retrofitted; choosing or paying for a plan is not built |
| Catalog: items, sections, price, photo, available flag | MVP | add/edit single item, photo | full editor (المنيو / الكتالوج) | single edits on phone, bulk on web |
| Catalog: sizes (variants), add-ons (option groups) | **MVP** | edit one item | bulk later | a burger with three sizes shown with one price would be wrong data; restaurants are the focus, so item editing handles sizes and add-ons from the start |
| Quick sold-out mode | V1 | yes | row toggle | peak-hour tool, phone only |
| Bulk price change with review, import and export file | V1 | no | yes | keyboard and files belong on a computer |
| Request a rider and follow its status (Delivery plan, phase 4) | **MVP** | yes | yes (الطلبات والتوصيل) | Delivery is the first priority; shops are its first requesters. Depends on Delivery phase 1, not on the catalog |
| Push for delivery events only (rider accepted, arrived at the shop, picked up, delivered, cancelled, nobody found) | **MVP** | yes | no | a shop must know without staring at the app; needs the Business native build (ADR-029) |
| Daily digest and other push | V1 | yes | no | needs the same build, but is not urgent |
| Callback requests («اتصل بيا») and WhatsApp order text | V1 | answer | list | no SMS provider needed |
| Insights charts (by hour, by action) | V1 | summary only | yes (الأرقام) | questions need room |
| English interface | V1 | yes | yes from day one | section 12 |
| Branch manager can manage members of own branch | V1 | yes | yes | role table says so, unbuilt |
| Add a branch | V1 | no | yes | rare, needs care |
| Orders from customers | Future | accept/prepare | list | needs signed-in customers (OTP) |
| Appointments | Future | - | - | clinics use phone and callback in V1 |
| Reports (scheduled, PDF) | Future | - | yes | CSV export is V1 |
| Offers, labelled promotion | Future | - | yes | section 11 |
| Numeric stock | Future | - | - | owner-only if ever |
| Custom roles | Future | - | yes | fixed roles are enough for the pilot |

### 4.4 Left out of the MVP on purpose

Orders, customer inquiries, appointments, daily digest, reports, English, bulk tools, numeric stock, add-branch, paid anything. The MVP is what one builder can ship and test: registering a shop, a better home, rider requests with a few push messages, a real catalog for the categories that already decided to have one, a plan engine, and honest numbers.

---

## 5. Category architecture

### 5.1 The registry (follows ADR-046)

A **capability** is a named module with its own API and screens. The registry lives in code (key, depends-on, which routes and screens it unlocks); **which categories get which capabilities is data**.

| Capability | Key | Depends on | Tag |
| :--- | :--- | :--- | :-: |
| Profile and hours (always on) | `profile`, `hours` | - | MVP |
| Catalog (views: menu, products, services) | `catalog` | - | MVP |
| Option groups and variants | `modifiers`, `variants` | `catalog` | V1 |
| Availability (available / sold out) | `availability` | `catalog` | V1 |
| Doctors | `doctors` | - | MVP (exists as `supportsDoctors`) |
| Callback requests | `inquiries` | - | V1 |
| Booking requests | `booking_requests` | `inquiries` | V1 |
| Orders | `orders` | `catalog`, customers | Future |
| Delivery requests | `delivery` | (orders optional) | V1 |
| Offers | `offers` | `catalog` | Future |
| Insights | `insights` | - | MVP |
| Team | `team` | - | MVP |

Rules: the API returns a business's capabilities with the business (`GET /me/businesses`), and the apps draw sections from that list, never from the category slug. Today both mobile apps check slugs (`branch/[id].tsx:27-30`, `category/[type].tsx:48`), so Business must stop doing it as part of M0/M1.

### 5.2 Capability by category (default settings)

● on by default · ○ available, off by default · ✕ blocked by rule · F planned later

| | Restaurant | Café | Pharmacy | Clinic | Barbershop | Gym | Lab | Supermarket | Retail |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| profile, hours, insights, team | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| catalog | ● menu | ● menu | ✕ | ○ services | ● services | ○ plans | ● tests (BL4) | ● products (BL4) | ● products |
| variants / modifiers | ● | ● | ✕ | - | ○ | - | - | ○ variants | ● variants |
| availability | ● | ● | ✕ | - | - | - | - | ● | ● |
| doctors | ✕ | ✕ | ✕ | ● | ✕ | ✕ | ✕ | ✕ | ✕ |
| callback / booking requests | ○ | ○ | ✕ | ● | ● | ○ | ● | ○ | ○ |
| delivery requests | ● | ○ | ✕ | ✕ | ✕ | ✕ | ✕ | ● | ○ |
| orders, offers | F | F | ✕ | ✕ | F | F | F | F | F |

Vocabulary is also data: restaurant says "المنيو / صنف / قسم", clinic "الدكاترة / كشف", retail "المنتجات", barbershop "الخدمات". Tab names show it (pharmacy: الخدمات; clinic: الدكاترة).

### 5.3 Adding a category without code

Admin screen, same as today's categories page plus one box: (1) names, icon, tint; (2) attribute fields (BL3); (3) tick capabilities from the registry (the screen refuses ticks that break dependencies or a restriction); (4) vocabulary strings in Arabic and English; (5) preview a sample shop. Code is needed only when a **new capability** is invented.

### 5.4 One catalog model for a burger, a T-shirt and a haircut

Prices are integer piasters in EGP (BL plan, business-platform §4). All three fit the same tables:

| Table | Key columns |
| :--- | :--- |
| `CatalogSection` | business, name (ar/en), sort |
| `CatalogItem` | business, section, `kind` PRODUCT or SERVICE, name, description, photo, `priceFrom` cache, `priceUpdatedAt`, active, sort |
| `CatalogVariant` | item, label (ar/en), `axes` JSON (e.g. `{size:"L"}`), `price`, `durationMin` (services), `sku` (optional), default flag, sort |
| `CatalogOptionGroup` | item, name, `minPick`, `maxPick`, sort |
| `CatalogOption` | group, name, `priceDelta`, sort |
| `BranchCatalogItem` | branch (place), item, `listed`, `priceOverride`, `available`, `availabilityAt` |

| Example | Item | Variants | Option groups |
| :--- | :--- | :--- | :--- |
| Burger | PRODUCT «برجر كلاسيك», section سندوتشات | size S, M, L with three prices | «إضافات»: pick 0 to 2, جبنة +10, بيض +8 |
| T-shirt | PRODUCT «تيشيرت قطن» | size × colour = 6 variants, each its own price, sku | none |
| Haircut | SERVICE «قصّة شعر» | «عادي» 30 min price A; «مع دقن» 45 min price B | «غسيل شعر»: pick 0 to 1, +price |

Branch listing and per-branch price override come from BL4's `BranchCatalogItem`. Availability is a yes/no with a time, never a count. Price changes write to the change log (BL4 rule).

### 5.5 Pharmacy

Medicines are never sold, ordered or delivered (approved guardrail). What a pharmacy gets: open/closed switch, hours and holiday exceptions ("open now" is computed from the hours, there is no duty rota), services (blood pressure, sugar, tests), insurance, contacts, insights, team, and later (after legal review) replies to «في دوا كذا؟». How the system stops a medicine being listed:

1. **Category rule:** the pharmacy category is `restricted`; the API refuses to enable `catalog`, `availability`, `orders`, `delivery`, `inquiries` for it (service check and an API test), so a pharmacy has no catalog to list into.
2. **Business override rule:** a business-level override cannot enable a capability that its category restricts.
3. **Other categories:** a supermarket or retail item goes through a **blocked-terms list** (data, editable by staff): a match makes the item "needs review" and not public until staff approve. This cannot be perfect; it is a tripwire, and staff review is the real control.
4. **Orders and delivery:** the order and delivery-request services refuse items flagged as needing review and any request from a restricted category.

This needs a legal check before any pharmacy catalog (open question 11 in the roadmap). Until then pharmacy catalog stays off, as BL4 decided.

---

## 6. Mobile screen map

Before a shop exists, the app shows two screens without tabs: **سجّل محلك** (find or add a shop, prove it) and **محلك تحت المراجعة** (states: under review, more information needed, rejected; designs 1 and 2). Once a shop is approved: four tabs **النهارده · الأصناف · الطلبات · المحل**. The tab names change by category (الأصناف becomes الخدمات or الدكاترة).

| Tab | Screens | Tag |
| :--- | :--- | :-: |
| **النهارده** | Shop front (sign, switch, customer preview, needs, yesterday) · override sheet (ساعة, ساعتين, لحد بكرة) · fix-it screens for each need | MVP |
| **الأصناف** | Item list (price board) · edit item with sizes and add-ons · photo · sections · empty first day | MVP |
| | Quick sold-out mode | V1 |
| **الطلبات** | Rider requests (new with quoted fee, list, status line, cancel) | MVP |
| | Callback requests · orders | V1, Future |
| **المحل** | Branch details (hours, exceptions, contacts, photos, landmark) · team and invite · plan and usage (read only) · business profile · support · sign out | MVP |
| | Language · notification settings and digest | V1 |

Rules: no list needs scrolling to find the switch; every screen has a loading, empty, error and saved state; targets at least 44, primary buttons 52; the owner never sees a screen that talks about something the category does not have. 

## 7. Web dashboard screen map

Separate app (`apps/web/business`), separate sign-in and audience. Layout: slim top bar (business and branch switcher, the lit sign, search, language, account), text navigation, working area, and a **live preview** of the shop as customers see it (collapsible; hidden under about 1100 px). The names below match the planning prototype.

| Screen (prototype name) | What it is for | Tag |
| :--- | :--- | :-: |
| النهارده | sign and status, needs, yesterday in one sentence | MVP |
| المنيو / الكتالوج | price board, inline editing with keyboard, groups, item editor with sizes and add-ons, empty first day (MVP); bulk price change with before/after, import and export (V1) | MVP basic, bulk V1 |
| الواجهة (profile) | name, description, photos, phones, weekly hours with exceptions, location on a map | MVP |
| الطلبات والتوصيل | rider requests and their route status (MVP); callback requests (V1); orders marked "جاي قريب" | MVP / V1 |
| الأرقام | by hour and by action, with a table view and empty state | V1 (MVP shows 7-day numbers) |
| الفريق | members, roles in plain words, branch limits, invites | MVP |
| الباقة | limits vs usage for Free, Professional, Premium; no prices | MVP read, grants by staff |
| Category switch | prototype-only control | - |

Web is where you build and review: bulk, files, reports, the full permission table. Mobile is where you act now. Admin staff tools (grants, blocked terms, category templates) live in the **admin** app, not the dashboard.

Reuse of `packages/ui`: app shell, tables, dialogs, fields, toast, skeleton, empty state, badge, tabs are used as is. New shared pieces to add: a keyboard data grid, a live-preview frame, small SVG charts, a switch-as-sign. Colours come from a new business palette in `@hawaleak/tokens` (section 12), applied by a theme attribute so admin keeps Quiet Heritage.

---

## 8. Core journeys

| # | Journey | Steps (short) | Tag |
| :--- | :--- | :--- | :-: |
| 0 | **I own a shop: find it, or add it, prove it, wait, then see my shop front** | sign up or sign in → search by name or phone → «ده محلي» (or «ضيف محلك») → prove it: a card from the Hawaleak team (approved at once), or a shop photo plus the officer's call to the listed phone → «تحت المراجعة» → push or app shows approved → the shop front opens. Side paths: «محتاجين معلومة منك» (reply with a note or photo), «اترفض» (reason shown, send again with other proof). A claim on a shop that already has an owner never replaces the owner; it opens a review (ADR-043). | MVP |
| 1 | Day one | approved or invited → sign in → see the shop front → fix the one "needs you" → add the first 5 items (photo of each) | MVP |
| 2 | Open the shop | open app → sign is dim → one tap → sign lights → done in 5 seconds | MVP |
| 3 | Close early | tap switch → choose "ساعتين" or "لحد بكرة" → shop shows closed with return time (override stays ≤ 24 h, API rule) | MVP |
| 4 | Lunch rush, item gone | الأصناف → quick mode → tap the item → customers see "غير متاح" with time | V1 |
| 5 | Prices before Eid | on web: select all in a section → raise by 10% → review before/after → save → change log has every price | V1 |
| 6 | Hire a cashier | المحل → الفريق → دعوة → role STAFF, branch → code on WhatsApp → they join in the app | MVP |
| 7 | Request a rider | الطلبات → اطلب مندوب → drop-off, receiver name and phone, what is being delivered → the quoted fee is shown (the shop types no price) → choose who pays the fee → send → a chosen rider accepts or declines → follow the line; push on each step | MVP |
| 8 | Hit the plan limit | add item 51 → friendly stop, nothing hidden, how to get more → owner archives or asks | MVP (engine) |
| 9 | Pharmacy changes holiday hours | المحل → المواعيد → add the exception → «فاتحة دلوقتي» recomputes from hours; no catalog anywhere | MVP |
| 10 | Clinic changes a schedule | الدكاترة → doctor → sessions and fee → saved, customers see it | MVP (exists) |

---

## 9. Database and API gaps

All additive (ADR-034). New tables are small and ship before their screens.

| Area | New | Notes | Tag |
| :--- | :--- | :--- | :-: |
| Capabilities | `CategoryCapability(category, key, config JSON)`, `BusinessCapability(business, key, enabled)`, `Category.restricted` | Registry in code; API returns list; checks dependencies and restriction | MVP |
| `GET /me/businesses` | add `category` (slug, names, vocabulary) and `capabilities[]` | without this the app cannot adapt | M0 |
| Visibility | `owner/places` filter uses `branch.edit` so STAFF and VIEWER get nothing | add a read route or filter by `business.view` | M0 |
| Business model | P1.7: `Place.businessId` NOT NULL, drop `PlaceOwner` | cleans the base before catalog tables reference it | M0/M1 |
| Business fields | description, logo, cover (later `Business.attributes` from BL3) | small, additive | V1 |
| Registration | no new tables: the app calls the existing P2 routes (`POST /claims`, `/claims/evidence`, `GET /claims/mine`, `POST /businesses`, `/businesses/duplicates`, `/businesses/:id/submit`, `/me/transfers`) with `X-Client-App: business`; `ONLINE_CLAIMS` must be on; a plain `USER` can use them (`permissions.ts:72`); `/me/businesses` must also list DRAFT businesses so the review screen can show their state; push on decision. **Built (M2):** `GET /me/businesses` carries `registration` (DRAFT, UNDER_REVIEW, MORE_INFO_REQUIRED, REJECTED) and is open to a plain USER (`business.mine`); `POST /me/claim-card` lets a signed-in account redeem a printed card (not behind `ONLINE_CLAIMS`); withdrawing a draft's claim sets the draft back to UNVERIFIED | MVP |
| Catalog | tables in 5.4, routes `GET/POST/PATCH /businesses/:id/catalog…`, `PUT …/branches/:placeId/catalog/:itemId`, `catalog.edit` enforced | extends BL4c | MVP |
| Catalog safety | `BlockedTerm`, `CatalogItem.reviewStatus` | section 5.5 | MVP with catalog |
| Entitlements | `Plan`, `PlanEntitlement`, `BusinessSubscription`, `BusinessEntitlementOverride`, `EntitlementsService.assert()` | section 11 | MVP |
| Insights | `GET /businesses/:id/insights?from&to&granularity` reading `UsageDaily` and raw events | business scope, `business.view`; hour view uses raw rows. **Built (M1):** `GET /businesses/:businessId/insights?days=1\|7\|30` returns per-day counts, unique phones, by-hour and `floor: true`; window = last N Cairo days ending today | MVP (day), V1 (hour) |
| New events | saves per day, search impressions per place | owner value; privacy rules of ADR-049 apply | V1 |
| Notifications | `PushToken`, `NotificationLog`, Expo push sender (Delivery plan builds the sender; Business registers its own device tokens with audience `business`); digest job later | ADR-029; Business native build | MVP (delivery events), V1 (digest) |
| Callback requests | `ContactRequest(place, phone, note, status, createdAt)`, public throttled POST, owner list and mark done, 30-day retention job | no OTP | V1 |
| Delivery | permissions `deliveries.view`, `deliveries.request`, `deliveries.cancel`; routes under `/businesses/:id/deliveries` | defined by the Delivery plan, section 10.1 | MVP |
| Audience | `dashboard` in `Audience` type, route-access spec column | one-line change plus tests | M4 |
| Version gate | per-app header and minimums | M0 | M0 |
| Admin | plan grants, category capability editor, blocked-terms list | admin app, new permissions (`plans.manage`, `catalog.review`) | MVP |
| Orders, appointments | not now | `orders.handle` exists, unenforced | Future |

## 10. Delivery integration

Business creates requests and follows status through the contract in the Delivery plan, section 10.1 ([`delivery-plan.md`](./delivery-plan.md); re-check names before building). **I define no second model.** The model is a `DeliveryRequest` with sources ADMIN, BUSINESS_MANUAL, BUSINESS_ORDER, CUSTOMER_REQUEST (only the first two active). What Business uses, in the Delivery plan's words:

| Need | Contract | Business side |
| :--- | :--- | :--- |
| Permissions | `deliveries.view` (all roles), `deliveries.request` and `deliveries.cancel` (OWNER, ADMIN, BRANCH_MANAGER, STAFF; branch limits kept), and `deliveries.confirm_cash` for the hand-back (name from the Delivery plan, section 9.2 step 10c; who holds it is for the Delivery plan to fix). New, beside the unused `orders.handle` | add to `business-permissions.ts` and the role table; enforce for real |
| Quote | `GET /businesses/:id/deliveries/quote?placeId&dropoffLat&dropoffLng` returns the fee and a straight-line distance (labelled so, ADR-050) | the form shows the quoted fee **before** sending ; the shop never types a price |
| Create | `POST /businesses/:id/deliveries` with `Idempotency-Key`; body: place, drop-off (label, point, note), recipient name and phone, cargo description and size, `feePayer` (`CUSTOMER_CASH` or `BUSINESS`). Source is `BUSINESS_MANUAL` | the app generates the key so a double tap makes one request |
| Cash | Default (pilot): the rider collects only the delivery fee (`cashToCollectPiasters` equals the fee when `feePayer` is CUSTOMER_CASH, else 0). Opt-in per shop (`BusinessDeliverySettings.cashHandbackEnabled`, switched on by staff after a talk with the shop, with a per-run cap): the shop adds `goodsCashPiasters`, the rider collects goods plus fee and hands the goods money back; the shop gets a push («مستني تستلم فلوسك»), taps «استلمت الفلوس» (CONFIRMED) or reports a dispute; overdue hand-backs stop the rider from going online | the field «المندوب يحصّل تمن الأكل ويسلّمهولك» exists only for opted-in shops . The goods amount, the cap error (`GOODS_CASH_OVER_CAP`) and the confirm button come from the contract. The hand-back is a separate record, never mixed with the fee ledger |
| Statuses | Request: PENDING, OFFERING, ACTIVE, COMPLETED, CANCELLED, UNFULFILLED, FAILED_RETURNED. A task has ASSIGNED, AT_PICKUP, PICKED_UP, AT_DROPOFF, DELIVERED | the line in the app: sent, rider accepted, picked up, on the way, arrived. In the Delivery MVP staff offer the run to **one chosen rider** who accepts or declines; a decline or expiry puts the request back to PENDING, shown as «بدور على مندوب تاني». The shop never picks the rider |
| Read | `GET .../deliveries`, `GET .../deliveries/:id` (rider first name and vehicle, timeline; no rider phone in the MVP) | list and detail |
| Cancel | `POST .../deliveries/:id/cancel`, 409 `CANNOT_CANCEL_AFTER_PICKUP`; `confirm-return` after FAILED | cancel button until pickup |
| Recipient data | name and phone entered by the shop; visible to the assigned rider only during the run, then masked; never in push text | the form says so in one line |
| Push | Delivery plan phase 2 builds `PushToken` and the Expo sender; shop is told on assigned ("rider on the way"), arrived at pickup, completed, cancelled, unfulfilled, and cash handed back | Business registers its own device token (audience `business`) and gets these; no address, phone or amount in the text |

Mismatch to flag: today's `DeliveryTaskSource` is `ADMIN | ORDER`, with no business, recipient or fee fields (`delivery.prisma:27-32,61-87`). The Delivery plan's `requesterBusinessId` and `requesterPlaceId` are what make tenant checks possible. Business must not own dispatch, rider data, fees or the state machine.

## 11. Subscriptions and monetisation

No payment code. No prices. Entitlements are data, checked in the API.

**Tables.** `Plan` (FREE, PROFESSIONAL, PREMIUM); `PlanEntitlement(plan, key, intValue | boolValue)` where an empty int means "no limit"; `BusinessSubscription(business, plan, startsAt, endsAt, source: DEFAULT | GRANT | MANUAL, note, grantedBy)`; `BusinessEntitlementOverride(business, key, value, startsAt, endsAt, reason, grantedBy)`.

**Entitlement keys (first set).** `catalog.items.max`, `catalog.photos.max`, `catalog.import` (flag), `catalog.variants` (flag), `team.members.max`, `branches.max`, `insights.history_days`, `reports.export` (flag), `notifications.digest` (flag), `delivery.requests.monthly_max`.

**Effective value** = active override, else active subscription's plan value, else FREE value. Counted live inside the same transaction that creates the thing, under a lock on the business row, so two phones cannot both create item 50 (needs a real-Postgres concurrency test).

**Downgrade and the 51st product.** Nothing is deleted, hidden or unlisted. Existing items stay visible to customers and editable. Creating new ones is blocked with a clear message and the usage meter turns gold. The owner chooses what to archive. Customers must never see a menu that quietly lost items because the owner stopped paying.

**Founding grant.** One `GRANT` row per pilot business at launch, with an end date; when it ends the business falls back to FREE (never to nothing). Staff create grants in the admin app.

**Free forever (decided by this plan, to confirm):** name, address, location, phones, WhatsApp, hours and exceptions, open/closed override, photos (cover and a reasonable gallery), category facts (services, insurance, etc.), appearing in search, browse and the map, **the menu or catalog customers rely on up to a limit set high enough for a normal small shop** (measure pilot shops before fixing it), availability, the owner's basic numbers (7 days), team up to a small size, correction of wrong information. Paid features save the owner time or add depth: import and export, bigger catalog and team, many branches, 90-day history and exports, scheduled reports, digest, labelled promotion.

**Search and promotion rule.** Plans never change organic ranking, never hide a closer or better result, never remove a place from results. Ranking stays by relevance, open now, distance, verified, freshness (ADR-051). Future paid promotion, if ever: one clearly marked «إعلان» slot per list, separate from organic results, shown only where it truly matches the query and is within the same area, never for pharmacies or any restricted category, honest distance shown, no effect on the organic order. Needs its own ADR.

---

## 12. Visual direction: «الواجهة» (the shop front)

**Signature.** The owner edits the real thing. The top of the app and the canvas of the dashboard are a faithful live preview of the shop as customers see it; every fact on it is tappable. Lists read like a price board: strong names, dotted leaders, tabular prices, generous rows, few boxes. No cards-of-cards, no gradients except where they mean something (the sign's glow).

**Colour.** Recorded in [ADR-057](../decisions/ADR-057.md); values live in `@hawaleak/tokens`. Measured (measured from the icon: navy `#030619`/`#10162E`, royal blue `#1A5EE6`, cyan `#32D0EA`, gold `#FBB824`). Day is the default; Night is designed too. Where the file's accent values fail as text, I derived darker text versions and say so.

| Role | Day | Night | Use |
| :--- | :--- | :--- | :--- |
| canvas / surface / surface 2 | `#F3F6FD` / `#FDFDFF` / `#E9EDF6` | `#060A19` / `#0E1425` / `#181E31` | page, sheets and inputs, quiet fills |
| separator | `#D0D4DF` | `#2A3144` | hairlines |
| ink / ink 2 / ink 3 | `#101524` / `#3F475B` / `#5C6375` | `#F0F3FA` / `#B0B7CA` / `#9298A8` | text |
| brand (action) | `#1A5EE6` fill | `#1A5EE6` fill | buttons |
| brand text, soft | `#2660D5`, `#DEEAFF` | `#4986FE`, `#0E2147` | links, focus, selected |
| cyan (live) | `#32D0EA` fill; text `#00727F` (derived) | `#32D0EA` | the lit sign, open, connected |
| gold (money, plans) | `#FBB824` fill; text `#8A6200` (derived) | `#FBB824` | plans, limits, grants only |
| danger | `#B41610` | `#FF7362` | errors |

Measured contrast (WCAG ratio, recomputed with the file's values):

| Pair | Day | Night |
| :--- | :-: | :-: |
| ink on canvas / surface | 16.81 / 17.90 | 17.75 / 16.51 |
| ink 2 on surface | 9.13 (canvas 8.58) | 9.14 |
| ink 3 on canvas / surface 2 | 5.55 / 5.12 | 6.83 (surface 2: 5.74) |
| white on brand `#1A5EE6` | 5.54 | 5.54 |
| brand text on canvas / on soft | 5.22 / 4.66 | 5.75 / 4.61 |
| cyan text on canvas | 5.23 (`#00727F`) | cyan on canvas 10.65 |
| navy on cyan fill | 9.83 | 10.65 |
| gold text on canvas | 5.07 (`#8A6200`) | gold on surface 10.46 |
| navy on gold fill | 10.38 | - |
| danger on canvas | 6.34 | 6.88 (on surface) |

Things to know and fix in the build:
1. The file's own accents fail as text: day cyan `#0096A6` is 3.28:1 and day gold `#B27F00` is 3.27:1 on canvas. They are artwork colours only; text uses the derived values above.
2. The file warns that gold is almost the hue of the "closing soon" amber. Rule: **gold appears only on plan, limit and money elements and never beside a status**, and "closing soon" is spelled out in words.
3. Cyan fill on the day canvas is 1.71:1 as a shape, so **cyan is never the only signal on Day**: the sign has text, the available dot sits next to a name and a strikethrough marks sold out. The sold-out hollow dot uses ink 3 (5.55), not a pale grey.
4. In Night, surface 2 against surface is 1.11:1 and separator against canvas 1.52:1, so structure comes from hairlines and spacing, never from fills alone.
5. The brand fill against the Night canvas is 3.56:1 (fine for a shape); the text version `#4986FE` carries links.

**Type.** Alexandria for names, prices, numerals, headings. IBM Plex Sans Arabic for text. Western digits, tabular. Alexandria's Arabic-Indic digits look odd in the designs, so Western digits are the rule (also ADR-048).

**Motion.** One moment: the open/closed switch changes the light of the whole shop front (sign glows or dims, awning desaturates; 450 ms ease-out). Everything else is quiet (120 to 200 ms). Reduce Motion: the change is instant and the words change («فاتح دلوقتي» / «مقفول دلوقتي»), so meaning never depends on light. Haptic tick on the switch (V1, native module).

**Web.** Not an admin template: no rail of grey icons, no row of KPI tiles. Slim top bar, text navigation, working area, persistent live preview, a keyboard-first catalog grid, charts only where they answer a question (the prototype shows it).

**Languages.** Both directions are designed . ADR-048 keeps the mobile apps Arabic only, so English costs: a string layer (none exists), removing hard-coded `writingDirection: 'rtl'` and `textAlign: 'right'`, a reload when the language flips, checking Latin glyphs, and English copy. **Order I recommend:** (1) the web dashboard bilingual from day one (new code, keys in both languages, like admin); (2) build the Business app's strings through a small layer in M1 (cheap while the screens are new) but ship Arabic; (3) turn English on in V1; (4) consumer app later, if ever.

**Identity change (approved 2026-12-16).** The Business app used Mada indigo. It now grows its look from its own icon, as the Delivery app does: a Business palette in `@hawaleak/tokens`, recorded in [ADR-057](../decisions/ADR-057.md), which amends ADR-048. The icon and the store listing already say blue, cyan, gold.

---

## 13. Milestones

Ordered by dependency, sizes S, M, L, no dates. Delivery's own phases are in [`delivery-plan.md`](./delivery-plan.md) section 13 (phase 0 prerequisites, 1 request core, 2 native build, 3 rider app, 4 Business requests, and so on).

| # | Milestone | Size | Contains | Acceptance | You can see or do |
| :--- | :--- | :-: | :--- | :--- | :--- |
| **0** | Prerequisites (shared with Delivery phase 0) | M | per-app minimum version; CI for mobile-business, mobile-delivery, api-client, auth-core; fix READMEs, `context.md` and the mobile and delivery architecture docs; the written owner-mode parity list; `GET /me/businesses` returns category, capabilities and DRAFT businesses; STAFF and VIEWER see their branches; theme saved; P1.7 (`businessId` NOT NULL, drop `PlaceOwner`) | raising the consumer minimum does not block Business (test); CI runs Business tests; a STAFF test user sees their branch; no document contradicts the three-app plan | Business tests on every push; nothing locks owners out |
| **1** | Shop front | M | new home (sign, switch, preview, needs from real data, yesterday), status states, landmark parity, Business palette (ADR-057), string layer, day insights route | yesterday's numbers equal the rollup in a test; every "needs you" item is real; closing the shop changes the public page; RTL snapshots; contrast spec for the new palette | the new home on your phone |
| **2** | Register a shop | M | سجّل محلك and تحت المراجعة screens; search and duplicates, claim by card, online claim with photo (camera only), add-a-business draft and submit, answer "more information", withdraw, transfer answer; states under review, more info, rejected; push on decision joins milestone 3's build | a new account claims a listed shop and sees it only after approval; a claim on an owned shop never replaces the owner; with `ONLINE_CLAIMS` off the screens say so and the card path still works; consumer owner-mode tests untouched | a stranger registers a shop from the Business app alone; **owner mode can now be scheduled for removal** (announce first) |
| **3** | Request a rider (with Business native build and push) | M | `deliveries.*` permissions, الطلبات tab, quote, create, list, detail, cancel, the goods amount and «استلمت الفلوس» confirmation for opted-in shops; Business native build with notifications; token registration; the five delivery push messages | tenant isolation (shop A cannot see shop B's requests); fee shown before send and equals the server's quote; recipient data absent from push and lists after the run; idempotent create | request a rider from the shop and watch it arrive. **Starts when Delivery phase 1 exists; its push part needs Delivery phase 2's sender; does not wait for the catalog** |
| **4** | Capabilities and plans | M | registry, `CategoryCapability`, restricted categories, entitlement tables and service, founding grants, admin screens, read-only plan screen | enabling catalog on pharmacy is refused; limit race test passes in real Postgres; effective-value tests | give a shop a grant in admin; limits show in the app |
| **5** | Catalog | L | BL4c extended: sections, items, variants and option groups (UI for sizes and add-ons included), branch listing, available flag, change log, blocked terms, admin read view, Business item list and editor, consumer display | piasters; burger, T-shirt and haircut on one board; 51st item refused on Free without hiding anything; no medicine path; customers see the same items | build a real menu from the phone |
| **6** | Web dashboard | L | `apps/web/business`, `dashboard` audience, live preview, catalog grid, import and export, الأرقام, الفريق, الباقة, bilingual (prototype first) | a dashboard token reaches no admin route; keyboard-only catalog edit; import error report | owners on a computer |
| **7** | Fast tools | S | quick sold-out mode, haptics | one-tap sold-out visible to customers within a minute | sold-out in one tap |
| **8** | Callbacks and English | M | `ContactRequest`, WhatsApp order text, English on mobile, daily digest | throttles; 30-day deletion; English snapshots | answer a customer; switch language |
| Later | Orders, appointments, scheduled reports, offers | - | need customer sign-in (OTP provider) and legal choices | - | - |

### One combined order: Delivery, Business and the consumer redesign

One founder, so "parallel" means: the work does not touch the same files or the same decisions. Items in the same row of the "Together" column can be done in turn without waiting for each other.

| Step | Delivery plan | Business plan | Consumer app and BL | Waits for |
| :--- | :--- | :--- | :--- | :--- |
| A | Phase 0 prerequisites (per-app minimum version, CI, docs, ADRs, test harness) | **M0** (the same work, done once) | continue the home and category redesign (in progress; JS-only, OTA) and BL2 | founder approval of the new ADRs |
| B | Phase 1 request core and guarantees; offers to one chosen rider (L) | **M1** shop front (M); then **M2** register a shop (M) | restaurants redesign finishes; BL3 attributes | A |
| C | Phase 2 native build and push (L): one Delivery build with camera, notifications and location, plus `PushToken` and the sender | **M3** (start): Business native build with the same push pieces; planned the same week, separate binaries | no native change needed | B |
| D | Phase 3 rider app redesign (L); Phase 4 Business requests (M, with goods cash and confirm for opted-in shops) | **M3** screens on the same contract | BL4a, b (search columns and engine) | C |
| E | Phase 5 rider onboarding and review (L); Phase 6 money and cash hand-back (L) | **M4** capabilities and plans (M) | BL4c catalog schema, built together with Business **M5** (not twice) | D |
| F | Phase 7 incidents and returns (M) | **M5** catalog (L); **M7** fast tools (S) | BL4d to e consumer discovery of the catalog | E |
| G | Phase 8 broadcast offers (M); Phase 9 location (M) | **M6** web dashboard (L, prototype first); **M8** callbacks, English, digest | consumer English only if the founder wants it | F |

What waits for what: Business M3 needs Delivery phase 1 (and phase 2's push sender for its notifications), not the catalog. Business M5 needs BL3 and BL4a-b. The consumer redesign is independent and ships by OTA, so it can run beside any step; only the **minimum-version change in step A** touches it. Founder-visible results: after B a new home and a way to register; after D a shop can send a rider; after F a real menu.

**How it fits the BL track.** BL2 and BL3 continue untouched. The catalog is built once: Business M5 is BL4c. The BL plan pauses P4 work until BL ends (`bl-business-location.md:21`), so M1 to M3 need the founder's explicit exception; I recommend granting it, since they do not touch search or location code.

## 14. Testing and acceptance

Jest v29 everywhere. Test first, verify live.

| Layer | Must have |
| :--- | :--- |
| API unit | permission map per role (including newly enforced `catalog.edit`, `orders.handle`, `branches.add`); entitlement effective-value table; capability dependencies and restrictions; price piasters validation; blocked-terms tripwire |
| API integration (real Postgres, throwaway DB) | entitlement race (two creates at the limit, one wins); tenant isolation on every new route (business A gets 404 for B, including ids in bodies); `dashboard` token cannot reach admin; insights equal rollups |
| Contract | zod schemas in `@hawaleak/types` against real responses |
| Mobile | stores and hooks; payload builders; role gating copy matches the table; no colour literals; RTL and LTR snapshots; text scale 1.3x and 2x; min target 44 |
| Web | keyboard grid operations; i18n key parity (`i18n:check`); focus visible; reduced motion |
| Accessibility | token contrast spec extended to the Business palette in both schemes; status never by colour alone |
| Live | curl on a running API; device check on iOS and Android in Arabic and English; one real shop for a day |
| Release | migrations on a fresh DB and on a copy of dev; additive only; rollback notes |

Acceptance for the whole MVP: a new owner registers a shop from the Business app alone (find or add, prove, wait, approved, shop front) and sees the three states under review, more information needed and rejected; a shop sends a rider request with the fee shown before sending and receives push when the rider accepts, arrives and delivers; an owner of a restaurant, a pharmacy and a clinic each open the app and see something right for their category; a pharmacy cannot get a catalog; a STAFF member sees their branch; the 51st item is refused without hiding anything; yesterday's numbers match the database; Business and consumer release independently.

## 15. Risks and open decisions

### Risks

| Risk | Mitigation |
| :--- | :--- |
| One builder, too much scope | MVP in 4.4; milestones small |
| Duplicating BL4 | M3 is BL4c; one schema |
| Owners distrust small numbers | say "floor" in the UI; never invent; opt-out undercount explained |
| Version gate locks out Business | M0 first |
| Medicine slips into a supermarket catalog | restriction + tripwire + staff review; legal check |
| Two owner UIs drift | parity list; owner mode frozen except bugs |
| English retrofit pain | string layer in M1 |
| Pilot shops game or misread plans | grants are data; limits generous; nothing deleted |

### Open, to decide at their step

**Decided on 2026-12-16 (founder):**
- Business palette from the icon (old question 1): [ADR-057](../decisions/ADR-057.md).
- Restaurants and cafés get the catalog, pharmacies stay off (old question 2): [ADR-059](../decisions/ADR-059.md).
- The order of work and the exception to the P4/P7 pause: [ADR-060](../decisions/ADR-060.md).
- Category worlds in the Consumer app: [ADR-058](../decisions/ADR-058.md).

**Still open.** No ADR yet. Plans and entitlements (section 11) need one before Business M4, because they touch ADR-003. The dashboard's audience, path and domain (questions 5 and 6) need one before M6, because they touch ADR-037. The rest are decided in the step that needs them.

| # | Question | Options | Recommendation | Blocks M1? |
| :--- | :--- | :--- | :--- | :-: |
| 3 | Availability | (a) none; (b) available/sold out flag; (c) numeric stock | (b); numbers only ever owner-private, Future | no |
| 4 | Inquiries without SMS | (a) none; (b) WhatsApp prefilled text; (c) guest callback request with phone number, throttled | (b) first, (c) in V1 for clinics, labs and barbers | no |
| 5 | Dashboard audience | (a) reuse `business`; (b) new `dashboard` | (b) as ADR-037 says | no (M4) |
| 6 | Dashboard path, domain, port | `apps/web/business`, `business.hawaleak.com`, 4704 | accept the suggestion | no (M4) |
| 7 | English on mobile | (a) not now; (b) strings layer now, English in V1; (c) English first | (b) | **yes** (string layer) |
| 8 | Free plan limits and grant length | measure pilot menus, then set | set after counting the pilot's largest menu | no (engine first) |
| 9 | Pharmacy extras (cosmetics, devices) | (a) off until legal; (b) allow with review | (a) | no |
| 10 | Do P1.7 (NOT NULL, drop PlaceOwner) now | yes/no | yes, in M0, before catalog tables | no |
| 11 | Owner mode removal date | (a) only after the parity list is met and an OTA banner; (b) now | (a) | no |
| 12 | Support WhatsApp number for the sign-in screen | founder gives one | needed before store release | no |

**Other approved decisions this plan leans on:** ADR-040 and ADR-013 (availability, catalog) as extended by ADR-059; ADR-047 (a second theme for `packages/ui` on the dashboard should be recorded when M6 starts); ADR-042 as superseded in part by ADR-056 (Delivery).
