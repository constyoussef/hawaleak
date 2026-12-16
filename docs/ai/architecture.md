# Architecture

Read this when a task touches module structure, data flow, the Prisma
schema, navigation structure, state management, or adds a new dependency.

## Backend (`apps/api`)

- **Framework**: NestJS (v11), TypeScript strict mode.
- **Module layout**: every feature under `src/modules/<name>/` follows
  `<name>.module.ts` / `<name>.controller.ts` / `<name>.service.ts` /
  `dto/`. Mirror this for new features rather than inventing a new layout.
  Controllers are thin; business logic lives in services; DTOs validate
  with `class-validator` decorators on every request body.
- **ORM**: Prisma (v7) via `@prisma/adapter-pg` over `pg`, PostgreSQL.
  Multi-file schema in `apps/api/prisma/schema/`: `schema.prisma` holds
  the generator and datasource; each domain has its own file (`place`,
  `category`, `area`, `user`, `doctor`, `owner`, `change`, `session`,
  `business`, `mfa`, `claim`, `jobs`, `transfer`, `usage`). Prisma reads the whole
  folder via `prisma.config.ts` in the package root; put a new model in
  the file of its domain (or a new file). Primary keys use `cuid()`.
  Migrations live in `prisma/migrations/` (`0_init` is a baseline of the
  schema that predates them — see [`release-policy.md`](./release-policy.md)).
- **Auth**: Passport.js + JWT with revocable sessions (`Session`, `sid` in
  the token) and opt-in rotating refresh tokens (P1.1; `sessions.service.ts`;
  see `docs/ai/security-policy.md`), in `src/modules/auth/`. Sign-in opens a
  session; `POST /auth/refresh`, `/logout` and `/logout-all` manage it.
  Tokens carry `aud` (`app` or `admin`); `JwtStrategy` checks the session and
  the account's current role on every call. Protect a route with
  `@UseGuards(JwtAuthGuard, PermissionGuard)` + `@Permission('…')`; the
  role-to-permission map is `auth/permissions.ts` (P1.5), and a new route
  must be added to the table in `auth/route-access.spec.ts`.
  `STAFF_ROLES` (`ADMIN`, `DATA_ENTRY`) lists who may sign in to the admin. `POST /auth/login` is staff-only.
  Owner-mode sessions (`/auth/owner/*`) accept a `PLACE_OWNER` or a `USER`;
  `POST /auth/owner/signup` (P2.8, behind `ONLINE_CLAIMS`) creates the `USER`.
  Admin two-step sign-in (TOTP + backup codes, P1.6) is in `auth/mfa/`;
  the secret is sealed with `MFA_KEY`. Permissions that need an admin
  token are listed in `ADMIN_AUDIENCE_ONLY` (`auth/permissions.ts`).
- **Businesses and memberships** (P1.3–P1.4): `src/modules/business/`. A
  `Place` belongs to a `Business` (`Place.businessId`); people act on it
  through a `BusinessMembership` (role, status, optional `MembershipBranch`
  limits). `BusinessAccess` answers every check (active membership + role
  permission from `business-permissions.ts` + branch limit; anything else is
  404). Routes: `/me/businesses`, `/businesses/:id`, `/members`, `/invites`,
  all under `@Permission('business.access')`. Claim cards and invites
  (`POST /auth/invite/accept`) create memberships; `AuditEvent` records
  changes. Owner routes (`modules/owner`) check "edit branches" through
  `BusinessAccess`.
- **Business lifecycle** (P2.1–P2.2, `modules/business/lifecycle.ts`): the
  one writer of a business's status, hidden state and branch status (table
  of allowed transitions, `version` guard, audit in the same transaction).
  Owner routes `POST /businesses/:id/hide|unhide|archive` and
  `PATCH /businesses/:id/branches/:placeId/status`; platform routes under
  `platform/businesses` (`platform-businesses.controller.ts`). Public
  reads use `PUBLIC_PLACE` / `PUBLISHED_PLACE` from `area/area.service.ts`
  (raw SQL: `PUBLISHED_PLACE_SQL`); never write a new public place query
  without one of them.
- **Drafts** (P2.6, `business/drafts.*`): `GET /businesses/duplicates`,
  `POST /businesses`, `POST /businesses/:id/submit`, all behind
  `OnlineClaimsGuard` and `@Permission('business.create_draft')`.
- **Claims** (P2.3–P2.7, `modules/claims/`):
  - `claims.controller.ts` / `claim-code.ts`: staff card codes and the
    owners panel (as before); redeeming a card (in `auth.service.ts`)
    also writes the `ClaimRequest` and verifies the business.
  - `claimant-claims.*`: the claimant's routes under `/claims`
    (`claims.submit`, behind `OnlineClaimsGuard`).
  - `platform-claims.*`: the officer's routes under `/platform/claims`
    (`claims.review`, not behind the flag).
  - `claim-transitions.ts`: the one claim status table.
  - `claim-evidence.ts`: EXIF GPS and distances.
  - `evidence.service.ts`: the private evidence bucket (presigned PUT and
    GET, 5 minutes, S3 client on R2, `R2_EVIDENCE_BUCKET`).
  - `online-claims.guard.ts`: `ONLINE_CLAIMS=on|off` (default off, 404 when
    off); `GET /health` reports it as `onlineClaims`.
- **Ownership transfers** (P2.9, `modules/transfers/`):
  `transfer-transitions.ts` (the status table, cooling-off), `transfer-ops.ts`
  (open, cancel and complete under the business lock), and three
  controllers: `businesses/:id/transfer` (Owner), `me/transfers`
  (`transfers.respond`) and `platform/transfers` (`transfers.decide`).
- **Usage analytics** (ADR-018, ADR-049, `modules/usage/`): the app posts
  `POST /usage/events` (a batch of up to 50 events with the phone's random
  install ID) and `POST /usage/searches` (no install ID); both are public,
  throttled per IP (120 a minute each, opting in to `ThrottlerGuard`
  because the 60/min default is not global) and answer 204 with no body.
  Staff and `PLACE_OWNER` tokens (via `OptionalJwtAuthGuard`) store nothing.
  `UsageEvent` rows are raw (90 days); `UsageSearch` holds only normalized
  words, result count, area and the Cairo date (random uuid id, no install
  ID, no time); `UsageDaily`, `UsageSearchDaily` and `UsageRollup` are the
  permanent totals and their done-markers. `cairo-day.ts` finds Cairo day
  boundaries (23/24/25-hour days). `GET /usage/summary` (`usage.view`, ADMIN
  from the admin app) reads totals for finished days and raw rows after the
  last rollup, and hides search terms used fewer than 3 times. It returns
  top places for PLACE_VIEW, CALL, WHATSAPP and DIRECTIONS, and per-day
  `uniqueInstalls` (distinct phones from raw events; null past 90 days).
- **Plan targets** (`modules/targets/`): `GET /platform/targets?areaId=`
  (`usage.view`, ADMIN from the admin app; staff and owners get 403) returns
  the Week 13 figures for the pilot area: places per type (demo places
  excluded via `source != DEMO`), doctors, % verified with weekly hours and a
  phone, % claimed (business with an active OWNER membership), owner
  `PlaceChange` rows and places in 30 days, and beta installs, searches and
  actions per 100 searches (a ratio, not a funnel: searches carry no install
  ID). It also returns `collection` (field collection): the current Cairo
  week (Saturday to Friday), places added this week, places added per Cairo
  day for the last 14 days (zeros included), this week's count per collector
  (`Place.collectedBy`, shown as the email's local part, never a full email or
  phone) and places verified this week; the weekly target is an admin-page
  URL param (`weekTarget`, default 30, clamped 1..500), not stored. Counts,
  groupBys and two raw queries only; the admin page is `/targets`.
- **Plan checklist** (`modules/plan/`): the editable "What's left" list
  at the top of the admin `/plans` page, and a "Plan: N left, M overdue"
  card on the admin home page. Table `PlanItem` (section enum incl.
  `BUSINESS`, Arabic and English titles, free-text owner, `@db.Date` due
  date, status TODO/IN_PROGRESS/DONE, note, optional `metric`, `sortOrder`,
  `doneAt`, `updatedById`); the migration seeds the starting items
  (idempotent, fixed ids). `GET /platform/plan` (`usage.view`) returns items
  ordered by section then `sortOrder`, a `summary` (total, done, inProgress,
  overdue = due before today in Cairo and not DONE) and, for items with a
  `metric`, the live value from one `TargetsService.report()` call (no
  duplicated queries; the list still loads if the report fails).
  `POST /platform/plan`, `PATCH`/`DELETE /platform/plan/:id` need
  `plan.manage` (ADMIN only, admin app). Setting DONE stamps `doneAt`,
  leaving DONE clears it; `updatedById` comes from the token. The admin
  mutates through server actions (`lib/actions/plan.ts`: origin check by
  Next, staff token from the session cookie in `apiFetch`).
- **Scheduled jobs** (P2.4, `modules/jobs/`): `@nestjs/schedule` in the
  API process. `JobRunner` wraps each job in a transaction-level Postgres
  advisory lock and a `JobRun` row; `JOBS=off` stops them all. Jobs:
  `evidence-retention`, `claim-info-timeout`, `draft-abandonment`,
  `branch-reopen`, `transfer-timers`, `usage-rollup` (01:10 Cairo: finished
  days into the daily totals, catching up missed days, 100 a run) and
  `usage-retention` (03:40: deletes raw events and searches older than 90
  days in batches of 5000, never past the last rolled-up day) (see
  [business lifecycle §6](../architecture/business-lifecycle.md#6-scheduled-jobs-existing-p24-adr-028)).
  A new job is a class with `@Cron` that calls `runner.run(NAME, work)`,
  idempotent and batch-limited.
- **API responses**: success `{ data: T, message? }`, paginated
  `{ data: T[], total, page, pageSize }`; errors are the NestJS default
  exception filter shape. Never leak raw Prisma errors to clients.
- **Opening hours**: `PlaceHours` (weekly intervals in minutes from Cairo
  midnight; `closesMin <= opensMin` = past midnight; 0→1440 = all day) plus
  `PlaceHoursException` (date ranges: closed or special hours).
  - `openStatus()` (`modules/places/hours.ts`) evaluates open now /
    closesAt / opensAt in `Africa/Cairo`, DST-safe, and is attached to
    every public place response (`null` = no structured hours yet).
  - `Place.openHours` (free text) is legacy display only.
  - Staff replace a schedule with `PUT /places/:id/hours`.
- **Uploads**: the client asks `POST /uploads/presign` (staff and place
  owners) for a presigned R2 PUT URL, uploads directly to R2, then saves
  the returned public URL on the place. Files never pass through the API.
  Claim evidence is separate: `POST /claims/evidence` presigns a PUT into
  the **private** bucket (`R2_EVIDENCE_BUCKET`, no public URL), and only a
  signed GET for `claims.review` holders reads it back.
- **Public discovery API** (`modules/places`, no auth):

  | Endpoint | Purpose |
  | :--- | :--- |
  | `GET /places/nearby?lat&lng&type&radiusKm&limit` | Nearest first, with `distanceKm` |
  | `GET /places/trending?type&limit` | By saves, then likes, then rating |
  | `GET /places/reels?page&pageSize&lat&lng&type` | Places with a video, `{ items, page, pageSize, hasMore }` |
  | `GET /areas` | Managed areas (M1.3): LIVE ones with `categories: [{ slug, count }]`; staff tokens get every area with `status` |
  | `GET /areas/resolve?lat&lng` | The LIVE area containing the point, else the nearest with `distanceKm` to its edge, else `{ area: null }` |
  | `GET /area` | Legacy, for installed apps: the default area (`PILOT_AREA_ID` slug, default `faqous`, else the first LIVE area) in the old shape `{ id: slug, name, nameAr, lat, lng, radiusKm, types, categories }` |
  | `GET /places/browse?area&type&lat&lng&openNow&delivery&open24h&q&page&pageSize` | Category list for one area (`area` slug, default as `/area`; COLLECTING areas are staff only, otherwise 404), open first then nearest (when `lat`+`lng` are inside the area + 5 km) or best rated; `{ items, total, page, pageSize, hasMore, usedLocation }`. With `q` it is **search v1** (`search.ts`): every item carries `match` (`name` / `category` / `offering` / `district`) and stronger matches sort first |
  | `GET /places/:id` | One place |
  | `POST /areas`, `PATCH /areas/:id` (ADMIN) | Create (COLLECTING by default) or edit an area; the slug never changes; first switch to LIVE sets `launchedAt`; status changes are logged |
  | `GET /areas/:id/coverage` (ADMIN) | Per category: places, verified, with hours, with phone, plus totals |
  | `POST /places/:id/like` and `/save` `{ on }` | Counter up or down, never below 0 |

  Staff-only (JWT + role) data-quality endpoints on the same controller:
  `GET /places/qa/summary`, `GET /places/qa?issue=missingHours|missingPhone|unverified|stale&page&pageSize`
  (DEMO places excluded) and `POST /places/:id/verify` (sets `verifiedAt`).

  **`Place.geo`** (BL1.2, ADR-050): a PostGIS `geography(Point, 4326)`
  column, `GENERATED ALWAYS` from `lat`/`lng` and GiST-indexed. The app never
  writes it and Prisma cannot select it (`Unsupported`); spatial queries will
  use raw SQL. Until BL1.3 ports them, nearby/browse still use the old
  in-code haversine path (`modules/places/geo.ts`).

  **Search v1** (`modules/places/search.ts`, pure): matching runs in code
  over the area's candidates, like the rest of browse (no `pg_trgm` at
  pilot scale). Text is normalised (أ/إ/آ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي,
  diacritics and tatweel stripped, Arabic digits, "ال" dropped from longer
  words), every query word must match a field, and words of 4+ letters
  tolerate typos (trigram similarity ≥ 0.4). Fields: names; type words and
  synonyms (`TYPE_WORDS`); cuisine plus the dishes it implies
  (`CUISINE_WORDS`), `offerings` (free text) and menu item names; district.
  Synonyms live in code for v1; search.md wants them in data later.

  Rules:
  - **The server returns data, never display strings.** Distance, crowd
    and type labels are formatted on the client.
  - Anonymous responses omit internal columns (`PUBLIC_OMIT`: notes, Wi-Fi
    SSID, entry status, collector); owners live in `PlaceOwner` and are never
    included; staff tokens get the full record.
  - **No mock fallbacks anywhere.** An empty database returns empty lists.
- **Doctors** (`modules/doctors`, Sprint 4): `Doctor` (the person:
  title, specialty as `@hawaleak/types` enum values) → `DoctorPractice`
  (one clinic: fee per clinic, booking) → `PracticeHours` (same semantics
  as `PlaceHours`). `doctor-status.ts` is pure: today's sessions, status,
  tiers and `q` matching (`SPECIALTY_WORDS`; "دكتور" matches every doctor).

  | Endpoint | Purpose |
  | :--- | :--- |
  | `GET /doctors?area&specialty&today&q&placeId&lat&lng&page&pageSize` | Doctors with a practice in one area (`area` as for browse; other practices dropped), ordered seeing now → later today → other days → no hours, then nearest or name; `{ items, total, page, pageSize, hasMore, usedLocation }` |
  | `GET /doctors/:id` | One doctor, every practice |
  | `POST /doctors` (staff) | Create, optionally with a first practice; `fieldCollected` records collector from the token |
  | `PATCH /doctors/:id`, `POST /doctors/:id/verify` (staff) | Edit, mark verified |
  | `PUT` / `DELETE /doctors/:id/practices/:placeId` (staff) | Upsert a practice (place must be a `CLINIC`; `hours` replaces the schedule) / remove it |
  | `DELETE /doctors/:id` (admin) | Delete |

  Anonymous responses omit `notes`, `source`, `collectedById`,
  `collectedAt`. The old single-doctor text columns on `Place` are
  deprecated (see `docs/product/data-model.md`).

- **Change log** (`modules/changes`, M1.4, ADR-022): every place write
  path records one `PlaceChange` row per changed field in the same
  transaction: staff create (one `created` row)/update/hours/verify, owner
  PATCH/hours/status override, doctors' practices (`practice:<doctorId>`
  on the clinic). Fields are Place columns, `attributes.<key>` (legacy
  mirror columns aren't logged twice), `hours` (old and new schedules) or
  `practice:<doctorId>`. Source: OWNER, STAFF (admin), COLLECTOR
  (`fieldCollected` or a data-entry account), SYSTEM (a revert). Owner
  `phone`/`whatsapp` changes set `needsReview`. `change-diff.ts` is pure.

  | Endpoint | Purpose |
  | :--- | :--- |
  | `GET /places/:id/changes` (ADMIN) | A place's history, newest first, with actor and `revertible` |
  | `GET /changes?needsReview&page&pageSize` (ADMIN) | Changes across places, with the place; `needsReview=true` is the owner phone queue |
  | `POST /changes/:id/revert` (ADMIN) | Restore the old value and log a SYSTEM change; 409 when already reverted or the field changed since; 400 for creation, category/area/point moves, `verifiedAt`, the status override and practices |
  | `POST /changes/:id/ack` (ADMIN) | Clear `needsReview` without changing the place |

- **Minimum-version gate** (M1.1, ADR-034): `AppVersionMiddleware`
  (`src/common/app-version.middleware.ts`, applied to every route in
  `AppModule`) reads `X-App-Version: <native>+<JS_BUILD>` and answers
  **426** `{ code: 'UPDATE_REQUIRED' }` when the JS build is below
  the app's minimum (env, read per request; unset or invalid = no
  minimum): `MIN_APP_JS_BUILD_BUSINESS` / `_DELIVERY` for `X-Client-App:
  business` / `delivery`, otherwise `MIN_APP_JS_BUILD_CONSUMER`, falling
  back to the old `MIN_APP_JS_BUILD`. Requests without the header (web, admin, old installs) and
  `/health*` always pass. `X-Client-Supports: categories`
  (`src/common/client-supports.ts`) lets clients opt in to places of
  data-only categories; others never receive `type: null`.
- **Error reporting** (M1.5, ADR-031): `src/instrument.ts` is the first
  import in `main.ts` and starts Sentry from `@hawaleak/utils`
  `sentryOptions()` (off without `SENTRY_DSN`). `SentryModule` +
  `SentryGlobalFilter` (`APP_FILTER`) report unexpected errors only, never
  4xx. `POST /health/sentry-test` (ADMIN) throws a deliberate 500 for the
  production check.

- **Testing**: Jest v29 + `ts-jest` (config in `package.json`). Every
  constructor-injected dependency in a `.spec.ts` needs a matching mock
  provider — see [`testing-policy.md`](./testing-policy.md).

## Web (`apps/web/*`)

- **Framework**: Next.js App Router only — no `pages/` directories.
  Server Components by default; `"use client"` only when interactivity is
  needed. Route protection: `src/proxy.ts` (Next 16's middleware) for
  redirects, plus a server-side role check in each section layout.
- **i18n**: `next-intl` with `messages/en.json` + `messages/ar.json` per
  app. Arabic sets `dir="rtl"` on `<html>`. Use Tailwind **logical**
  properties (`ms-`, `me-`, `ps-`, `pe-`) — never `ml-`/`mr-`/`pl-`/`pr-`.
- **UI**: Tailwind (v3) + `@hawaleak/ui` on the **Quiet Heritage** design
  system — read [`docs/design/README.md`](../design/README.md) before any
  UI work (tokens, components, patterns, do and don't, setup checklist).
  The rules that break builds or reviews:
  - `@hawaleak/tokens` is the source of truth. Apps import
    `@hawaleak/tokens/dist/tokens.css` (light by default, dark from the
    device), then `@hawaleak/ui/src/globals.css`, and take the ui
    Tailwind preset (`packages/ui/tailwind.config.ts`). The landing site
    uses the tokens preset directly.
  - Style with token classes only (`bg-surface`, `text-ink-2`,
    `border-separator`, `bg-brand`, `bg-cat-teal-soft`). The shadcn
    aliases (`bg-primary`, `text-muted-foreground`…) were removed in MD.5;
    raw palette colours and hex literals are not used.
  - `@hawaleak/ui` has no copy of its own (strings come in as props or
    `labels`). Components that use hooks, Radix or context — Button
    included — are `"use client"`; server pages must not import plain
    constants from a `"use client"` module (they arrive as client
    references, not values).
  - Destructive actions confirm through ConfirmDialog (admin:
    `useConfirm`), never `window.confirm`.
  - A Dockerfile for an app using either preset must install and build
    `@hawaleak/tokens`.
  - Font: IBM Plex Sans Arabic (`next/font/google`, `--font-plex`).
- **Website shell** (`apps/web/landing`): the home page renders its own
  header and footer; every other page wraps in `SiteShell`
  (`src/components/site/`), whose nav points back to the home sections
  and whose language switch keeps the current path. Pages read messages
  directly (`src/lib/landing.ts`), not via next-intl. Directory pages
  come in M4 (see `docs/applications/website.md`).
- **Admin panel** (`apps/web/admin`) admits staff only, in two sections
  sharing one shell:
  - `(admin)/*` (`/dashboard`, `/users`, `/reports`, `/settings`) —
    `UserRole.ADMIN` only.
  - `/entry/*` (place data entry) — `ADMIN` and `DATA_ENTRY`.

  Each section layout calls `requireRole()` (`src/lib/auth/session.ts`);
  `proxy.ts` redirects are UX, not authz. All API calls go through the
  server-only `apiFetch()` (`src/lib/api.ts`), which attaches the staff
  JWT from the encrypted NextAuth session cookie — the token is never put
  on the session object, so it never reaches the browser. The proxy
  refreshes that token (P1.2; see `docs/ai/security-policy.md`), and a 401
  ends the admin session. Place-form
  choice fields store fixed values (existing Arabic data) behind stable
  keys in `src/lib/validations/options.ts`; only the labels are
  translated, so never change a stored value to "fix" a label.

## Mobile (`apps/mobile`)

- **Framework**: Expo (SDK 57) + expo-router (file-based routing under
  `src/app/`), New Architecture. No NativeWind or Tailwind: styling is `StyleSheet` + tokens.
- **Layout**: screens in `src/app/`, components in `src/components/`,
  global state (auth/user) in Zustand stores under `src/store/`, server
  state through TanStack Query hooks under `src/hooks/`. HTTP goes through
  the axios instance with a JWT interceptor — never `fetch()` directly.
  The same client sends `X-App-Version: <native>+<JS_BUILD>` on every
  request; a 426 `UPDATE_REQUIRED` from the API sets `useUpdateGate` and
  the root layout covers the app with the update screen (M1.1, ADR-034).
  API changes stay additive so installed builds keep working; the gate
  (`MIN_APP_JS_BUILD` on the API, default 0 = off) is the safety valve,
  not the plan.
  Request location permissions before using `expo-location`; handle denial
  gracefully. Never hardcode coordinates or place IDs.
- **Consumer app (Sprint 2)**: 4 tabs, الرئيسية · الخريطة · المحفوظات ·
  حسابي (`app/(tabs)`). Reels is no longer a tab; `app/reels.tsx` is a
  plain stack route kept for later.
  - Routes: `app/(tabs)/index.tsx` (home: slogan, search, every category
    as tiles from `useArea` counts, a time-aware card, "open now"
    list), `app/category/[type].tsx` (the category's world),
    `app/search.tsx` (search v1: results grouped by `match`, open-now and delivery chips), `app/place/[id].tsx`
    (actions-first themed profile).
  - **One list pattern**: `components/places/PlaceCard` (name,
    `OpenStatusLine`, "distance · key attribute", call button) used by
    home, category, search, Saved and staff recent. Status text comes from
    `openStatusLabel` in `lib/format.ts` (Cairo time, never the device
    zone); calling/WhatsApp go through `lib/contact.ts`.
  - Data: `useArea()` (`GET /area`) and `useBrowse(params)` (infinite
    `GET /places/browse`, waits for the location decision, sends booleans
    only when on). Category accents live in `colors.category` tokens.
- **Category worlds (ADR-058)**: each category opens its own layout.
  `components/worlds/registry.ts` maps a category slug to a `World`
  (`List`, optional `Profile`, optional `Frame`, optional `accent`, and
  the home `tile` motif). `worldFor(category)` returns the world: a known
  slug, else the clinics world for a category with `supportsDoctors`, else
  the data-driven generic world, so a category added in the admin works on
  day one. `app/category/[type].tsx` and `app/place/[id].tsx` read the
  registry and name no category; a list opens a place with
  `?from=<slug>` so the loading and error states render inside that
  world's `Frame` (Ember, the gym theme). Worlds: restaurants (Ember),
  pharmacy, clinics and doctors (one world, two entries), cafe,
  barbershop, gym (always dark, its own theme), lab, supermarket, makeup,
  generic. A world decides layout only; capabilities still decide
  features, and the data rules do not change (real data only, only
  `filterable` fields filter, via `filterDefinition`; options come from
  the category definitions).
  - `components/worlds/shared/` knows no category: `Glass` (panel),
    `CallButton`, `StatusText`, `PlaceActionBar`, `PlaceRow`, `tint`
    (`useTint`, `useAccentTint`, text-on-solid chosen by contrast),
    `useWorldFilters` and `useWorldList` (filter state, paged browse),
    `WorldFlatList` (canvas, paging, refresh, skeleton, collecting, empty
    and error states), `Collecting` (`isCollecting`), `facts`.
  - Place pages: `worlds/profile/ProfileShell` is the one shared page
    (tracking, collapsing bar via `places/useCollapsingHeader`, action bar,
    hours, access, address, claim); a world supplies its opening
    (`openings.tsx`). Restaurants keep their own page (`restaurants/`).
  - Home (`components/home/`): the slogan hero, large search, and
    `CategoryGrid` over every active category (real counts, `layout.ts`
    rows that always close, `pickLead` leads only with a category that has
    places, empty categories grouped as "جاي قريب"). Plurals go through
    `lib/plurals.ts`; distance through `distanceParts` in `lib/format.ts`.
  - Colour: the Consumer app uses `consumerPalettes`
    (`packages/tokens/src/consumer.ts`, ADR-057); Business and Delivery
    keep `madaPalettes`. `theme/gradients.ts` holds the gradient helpers.
- **Doctors (Sprint 4)**: a "دكاترة" tile (shown when the area has
  clinics) → `app/doctors/index.tsx` (specialty grid) →
  `app/doctors/list.tsx?specialty&today&q` ("بيكشف النهارده" on by default
  before 18:00 Cairo) → `app/doctor/[id].tsx` (one card per clinic: today
  line, fee, booking, call/WhatsApp/directions, weekly schedule).
  `components/doctors/DoctorCard` follows the PlaceCard pattern; display
  strings in `lib/doctors.ts`; data via `hooks/useDoctors.ts`. Clinic
  profiles list their doctors (`PlaceDoctors`), search has a "دكاترة"
  group, and home shows `DoctorsTodayCard` 06:00–18:00 Cairo (the night
  pharmacy card 22:00–06:00; one card at a time). Staff add and edit a
  clinic's doctors from the clinic's edit screen (`app/staff/doctor.tsx`;
  one session per day in the app, more in the admin).
- **Owner mode (Sprint 5)**: حسابي → "أنا صاحب مكان" →
  `app/owner/start.tsx` (claim with the card's code, or sign in with
  phone + password; errors mapped by `lib/ownerAuth.ts`). `app/owner/*`
  is guarded for `PLACE_OWNER` (start is exempt). "مكاني"
  (`owner/[id]/index.tsx`): the big open/closed-now toggle (presets via
  `lib/ownerStatus.ts`, capped below 24 h) and "رجّع للمواعيد العادية",
  then hours + exceptions, contact, photos (storefront, menu), offerings +
  delivery, and doctors' fees/hours for clinics. Data via
  `hooks/useOwner.ts` (mutations also invalidate the public queries). A
  401 from `/auth/*` never signs the user out; other 401s do. A card adds
  a co-owner (max 3, ADR-012); the admin place page lists owners (masked
  phones, ADMIN only) with a Remove action.
  - **Claims, drafts and transfers (P2.8–P2.9, JS build 5)**, shown only
    when `GET /health` says `onlineClaims` (`useOnlineClaims`): "Claim this
    place" on a place page (`components/owner/ClaimThisPlace`) →
    `owner/claim/[placeId].tsx` (camera only, no gallery; GPS with its
    accuracy); "Add my business" → `owner/add-business.tsx` (duplicate
    check, then the draft) → `owner/submit/[businessId].tsx`; my requests
    and their status in `owner/requests.tsx`; answering the team's
    "more information" in `owner/answer/[id].tsx`; sign-up or sign-in in
    `owner/account.tsx` (phone + password, no SMS code). The owner layout
    admits a `USER` for these. `components/owner/TransferCards` shows an
    incoming or outgoing transfer with Accept and Object. Data via
    `hooks/useTransfers.ts`.
- **Staff field tool**: `app/staff/*` (guarded layout).
  - Quick add (`components/staff/QuickAddForm.tsx`): GPS with accuracy,
    camera photo, name, phones, structured hours (`HoursEditor`;
    `lib/hoursForm.ts` converts to and from the API's weekly rows),
    delivery, type extras, and a duplicate warning within 50 m.
  - The draft persists (`useQuickAddDraft`) until a save succeeds.
  - Sign-in at `app/login.tsx`; entry from the Account tab.
- **Data layer**:
  - `src/lib/api.ts` is the axios client.
  - Hooks: `usePlaces` (nearby → falls back to trending without location),
    `useReels`, `usePlaceActions` (optimistic like/save with rollback),
    `useUserLocation` (`null` when denied — screens must still work, just
    without distances).
  - API types come from `@hawaleak/types` (`PublicPlace`, …); don't
    redefine them in the app.
  - Display strings are built in `src/lib/format.ts`.
  - Likes/saves are device-local (`useSavedStore`) until mobile accounts
    exist; the API keeps only the counts.
  - Every list has loading, empty and error states (`components/states/`),
    **never invented data**.
- **Maps/location**: Mapbox (`@rnmapbox/maps`) + `expo-location`.
- **Theme (light + dark)**: all colors live in `src/theme/tokens.ts`
  (Heritage palette, `MEDIA` for photo/video chrome) next to the
  `radius`, `space`, `elevation` and `typeScale` tokens. Components never
  contain color literals — style with
  `const makeStyles = (t: Theme) => StyleSheet.create({...})` +
  `useThemedStyles(makeStyles)`. Appearance follows the system unless
  the user picks Light/Dark in Profile (`useThemeStore`, persisted).
  `src/theme/tokens.ts` derives from `@hawaleak/tokens` ("Quiet Heritage",
  the source of truth for colour, space, radius and type; change values
  there, not here) and keeps the old names as aliases (`accent`,
  `success`, `warning`, `hairline`). Its spec checks WCAG AA of text and
  status colours over canvas, surface and surface2 — run it whenever
  tokens change.
- **Solid design system** (clean opaque cards; iOS and Android look the
  same):
  - Every surface is opaque: `canvas` page, `surface` cards, `surface2` for
    pressed states and inner panels, `hairline` separators. Depth comes
    from **elevation, not translucency**: `theme.elevation.card|raised|overlay`
    are StyleSheet-ready shadow props plus Android `elevation`, spread
    onto a view that has a non-transparent `backgroundColor`.
  - Use the tokens, never literals: `radius` (xs 6 · sm 10 · md 14 ·
    lg 20 · pill), `space` (4-point scale) and `typeScale`
    (largeTitle / title1 / title2 / headline / body / callout / label /
    caption / micro; `display` and `title` are old aliases).
  - Status colours: `open` green, `closingSoon` amber, **`closed` is
    grey (never red)**. `danger` red is for errors and destructive
    actions only.
  - Primitives live in `src/components/ui`: `Surface`, `IconButton`
    (`media` variant over photos and video), `Chip`, `SearchField`,
    `AppText`. Press feedback is the same on both platforms (`surface2`
    fill, or 0.7 opacity on media) — no `android_ripple`.
  - Primary actions are solid `brand`.
  - Reels is **always-dark media**: `MEDIA` tokens (`MEDIA.chip` chips),
    `useMediaStatusBar()`, in both themes.
  - Tabs are a custom JS bar (`components/navigation/TabBar.tsx` through
    `expo-router/js-tabs`), not the system bar. Screens end above it, so
    anchor floating UI with `<BottomOverlay>`, never with hard-coded
    `bottom:` offsets. Tab order follows the forced RTL.
  - IBM Plex Sans Arabic is loaded at startup (`@expo-google-fonts/ibm-plex-sans-arabic` +
    `expo-font` in `app/_layout.tsx`; the splash stays up until it is
    ready). Each weight is its own family (`FONT.regular|medium|semibold|bold`,
    used by `typeScale`) because Android can't pick weights from one
    family name — don't use `fontWeight`.
  - **No platform-only visual effects**: no blur, no native glass, no
    Android-only ripple or iOS-only material. If it can't look the same on
    both platforms, don't use it.

## Categories as data (M1.2, ADR-026)

- `Category` + `AttributeDefinition` rows replace the `PlaceType` enum and
  the per-type columns; a place has `categoryId` and `attributes` (JSONB,
  validated in `apps/api/src/modules/categories/attributes.ts`). Never add a
  type-specific column again: add an attribute definition.
- **Compatibility with installed apps (ADR-034), until the old columns are
  dropped after M3:**
  - The six built-in categories carry `legacyType`. Writes keep `Place.type`
    and the legacy columns in sync from `attributes`
    (`legacyColumnsFrom`); old bodies with legacy columns are mapped onto
    attributes (`attributesFromLegacy`). The mapping lives in the generated
    `legacy-attributes.ts`, checked against the migration by a spec.
  - `?type=` filters still work (mapped to the legacy category).
  - Places in categories added as data have `type: null`. Installed apps
    index icons by `type` and would crash, so place lists include them
    only for clients sending `X-Client-Supports: categories`
    (`common/client-supports.ts`). The admin and app versions built for
    categories must send it; nothing else should.
  - `X-Client-Supports: place-duplicates` (BL2b) on `POST /places`: the
    server runs the duplicate check and answers 409
    `{ code: 'POSSIBLE_DUPLICATE', candidates }` unless the body has
    `confirmNotDuplicate: true`; the staff app also sends `gpsFix`
    (`{ lat, lng, accuracyM, at }`), which is evidence only. Older apps
    save as before; their candidates are only recorded in the evidence
    `checks` (`places/collector-checks.ts`).
- Browse filters: `category=<slug>` and `attr.<key>=<value>` (active,
  filterable definitions only). Search reads category names/keywords and
  choice labels/keywords from the data, not from code.
- Doctors practise at categories with `supportsDoctors`.

## Shared packages

- `@hawaleak/types` — types and enums only. No logic, no imports from
  other `@hawaleak/*` packages. Never redefine a shared type locally in an
  app; changes must be backwards-compatible for all consumers.
- `@hawaleak/utils` — pure functions only (e.g. `cn()`, `formatDate()`,
  `crowdStatusColor()`). May import from `@hawaleak/types`.
  `scrubEvent()` / `sentryOptions()` are the one Sentry setup for the API,
  admin and website (M1.5): errors only, minimum data collected, every
  event scrubbed of passwords, codes, tokens and phone numbers. Change the
  scrubbing there, never per app.
- `@hawaleak/i18n` — typed Arabic/English i18n for the Expo apps
  ([ADR-061](../decisions/ADR-061.md)); no runtime dependencies (React and
  zustand are peers). Arabic catalogue is the source, English is typed
  against it (`defineSource` / `defineLocale`), `createCatalogue(...)`
  gives `t()`/`bind()`, `useT`/`useLocale`/`I18nProvider`, number and Cairo
  date formatters that do not rely on Hermes `Intl` (Hermes ignores
  `-u-nu-latn` and has no `Intl.PluralRules`), `createLanguageStore`
  (`hawaleak-language`), and, under `/testing` and `/guards`, parity helpers
  and the ratchet scanners behind each app's `src/__tests__/i18nGuards.test.ts`
  (hardcoded Arabic and physical left/right style props may only shrink; after
  migrating a file run the test with `UPDATE_I18N_ALLOWLIST=1`). An app that
  uses it declares it in `dependencies` and adds its build to
  `eas-build-post-install`. Apps keep their own feature catalogues
  (`apps/mobile/src/i18n/account.ts`).
- `@hawaleak/ui` — web-only components; do **not** import it in
  `apps/mobile`. No business logic inside UI components; both LTR and RTL
  must work out of the box.
- Rule of thumb: code used by 2+ apps belongs in `packages/`.

## TypeScript config rule

Do not include `"baseUrl": "."` or `"ignoreDeprecations"` in
`tsconfig.json` files — with `"moduleResolution": "bundler"` path aliases
work natively, and the deprecated form triggers TS 6.0 `TS5101` errors.

## Toolchain notes

- **pnpm 10** (pinned via corepack in root `package.json`). pnpm 10 blocks
  dependency postinstall scripts by default — after a fresh install,
  generate the Prisma Client explicitly:
  `pnpm --filter @hawaleak/api prisma:generate`
- Builds orchestrated by Turborepo (`pnpm dev` / `pnpm build` /
  `pnpm typecheck` at the root).
