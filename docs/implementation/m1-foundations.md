# M1 — Foundations

Status: **built, finishing** (2026-12-10). M1.1–M1.3 are in production
(app on OTA `JS_BUILD` 3). M1.4 and M1.5 are merged into `dev`, not
deployed. M1.6 and M1.7 are in review. Left for the exit criteria: deploy
(with `prisma migrate deploy`), the production Sentry test, the website
uptime monitor and a Neon restore test.
Goal: the data foundations every later milestone needs — categories as
data, managed areas, the change log, compatibility, operations — with no
regression for installed apps.
Decisions: ADR-010, 015, 016, 022, 026, 031, 032, 034.

Order inside M1 (each item is its own PR): **M1.1 → M1.2 → M1.3 → M1.4
→ M1.5 → M1.6 → M1.7.** M1.1 (the update screen) ships first so it is on
phones before any change that might need it.

---

## M1.1 Minimum-version gate (ADR-034)

**Scope.** The app identifies its version; the API can require a minimum;
the app shows an update screen.

**Functional requirements**
1. The app sends `X-App-Version: <native version>+<js build>` on every
   request (native version from the build; a `JS_BUILD` integer constant
   bumped on every OTA release).
2. The API reads `MIN_APP_JS_BUILD` (env, default 0). A request with a
   lower JS build → **426** `{ code: 'UPDATE_REQUIRED' }`. Requests
   without the header (old installs, web, admin) pass.
3. On 426 the app shows a full-screen "فيه تحديث جديد لازم" with a store
   button (iOS/Android URL from config) and, if an OTA is available,
   "حدّث دلوقتي" (reload).

**Edge cases.** Offline: no gate. The gate must never block `/health`.
OTA already downloaded but not applied: the screen offers reload.
**Tests.** API middleware spec (above/below/missing header, health
exempt); app interceptor + screen helper spec.
**Acceptance.** Setting `MIN_APP_JS_BUILD` above the current build on dev
shows the screen; resetting it restores the app.
**Deployment.** API first (default 0 → no effect), then OTA.

## M1.2 Categories as data (ADR-026)

**Scope.** Replace the `PlaceType` enum and per-type columns with
`Category` + `AttributeDefinition` + `Place.attributes` (JSONB), keeping
old app versions working.

**Data**
- `Category { id, slug (unique, latin), nameAr, nameEn, pluralAr,
  pluralEn, icon (Ionicons name), colorKey (one of a fixed token set),
  sort, active, supportsDoctors (bool), keywords (text[]: search
  synonyms, Arabic + English), legacyType (PlaceType?, unique) }`
- `AttributeDefinition { id, categoryId, key (unique per category),
  type (BOOL | CHOICE | MULTI_CHOICE | NUMBER | TEXT), labelAr, labelEn,
  options (JSON: [{ value, labelAr, labelEn, keywords[] }]), unit?,
  filterable, showOnCard, sort, active }`
- `Place.categoryId` (FK, required after migration), `Place.attributes`
  (JSONB, default `{}`), GIN index on `attributes`.
- `Place.type` becomes **nullable** and is kept in sync for the six legacy
  categories (compat); new categories leave it null.

**Migration (one PR, data-only steps idempotent)**
1. Create the six categories with `legacyType` set and definitions for
   their current type-specific columns (e.g. restaurant: `cuisine`
   CHOICE from admin OPTIONS, `avgMealPrice` CHOICE, `tableReservation`
   BOOL, `outdoorSeating` BOOL; pharmacy: `bloodPressure`, `bloodSugar`,
   `labTests`, `cosmetics`, `insurance` …).
2. Copy column values into `attributes`; set `categoryId` from `type`.
3. Keep the old columns (read-only) until M3 ends; a later destructive
   PR drops them.

**API**
| Method | Path | Roles | Notes |
| :--- | :--- | :--- | :--- |
| GET | `/categories` | public | active categories + definitions + options |
| POST/PATCH | `/categories`, `/categories/:id` | ADMIN | |
| POST/PATCH | `/categories/:id/attributes`, `…/:attrId` | ADMIN | key and type immutable once used |
| GET | `/places/browse?category=<slug>&attr.<key>=<v>` | public | `type=` still accepted (mapped via `legacyType`) |
| POST/PATCH | `/places`, `/owner/places/:id` | as today | accept `categoryId` + `attributes`; still accept legacy fields and map them |

- **Validation:** `attributes` checked against the category's active
  definitions: unknown keys rejected; BOOL boolean; CHOICE one of the
  options; MULTI_CHOICE subset; NUMBER finite within 0–1e6; TEXT ≤ 200.
- **Responses (compat):** every place carries `category` (slug, names,
  icon, colorKey), `attributes`, **and** the legacy `type` + legacy
  columns (derived from attributes for legacy categories) until the old
  columns are dropped.
- **Search:** `TYPE_WORDS` and `CUISINE_WORDS` move into
  `Category.keywords` and option `keywords`; matching includes choice
  labels.
- **Doctors:** "is a clinic" becomes `category.supportsDoctors`.

**As built (API, 2026-12-09) — decisions beyond the plan above:**
- Legacy columns are kept **in sync on write** for the six built-in
  categories (rather than derived per response), so every read path keeps
  returning them unchanged.
- `hasDelivery`, `menuUrl` and `isOpen24Hours` stay shared `Place` columns
  (owners edit them for any category; browse filters on them).
- Clinic's `specialty`, `doctorName`, `doctorTitle`, `consultationFee`,
  `attendanceDays`, `hasMultipleDoctors` became **inactive** definitions
  (the doctors module replaced them): data kept, hidden.
- Option values are the admin's latin OPTIONS keys; stored Arabic values
  map onto them, and values that aren't options are kept as-is.
- New: `X-Client-Supports: categories`. Without it, place lists leave out
  places whose category has no legacy type (installed apps would crash on
  `type: null`).
- `GET /area` adds `categories` (counts by slug) next to `types`.

**As built (admin, 2026-12-09):**
- `/categories` (ADMIN): list with place counts; create and edit a
  category (names, plurals, slug fixed after creation, colour from the
  eight `cat-*` keys, icon from a curated set of 60 Ionicons names that
  each have a lucide twin, keywords, doctors, active); add and edit
  attributes in a dialog. Order is a number field, not drag and drop.
  Option values can't be edited once saved; removing an option leaves
  places' values as "old value".
- One place form for every category: shared fields, then fields built from
  the category's definitions. `hasDelivery` and `menuUrl` moved to the
  shared section (they're shared columns). Only changed attributes are
  sent on edit, so migrated values that aren't options survive a save.
- Moving a place to another category is a select on the edit form, behind
  a confirmation that lists the fields that will be dropped (and warns
  when doctors would be hidden).
- Place list filter, table, QA page and new-place picker read categories;
  old `?type=` links still work. The admin sends
  `X-Client-Supports: categories`. Save errors show the API's reason.

**As built (app, 2026-12-09):**
- Categories from `GET /categories`, kept in AsyncStorage for offline
  launches; until the first fetch, the six built-ins and their active
  fields, generated from the migration (`lib/builtinCategories.ts`; a test
  checks it still matches). Sends `X-Client-Supports: categories`.
- `PublicPlace.type` is now `PlaceType | null` in `@hawaleak/types`; every
  screen draws a place from `place.category` (icon, colour, name), and
  doctors follow `supportsDoctors`. `CategoryAwarePlace` is gone.
- Home/search tiles from the area's `categories` counts in admin order;
  the category screen takes a slug (old `/category/PHARMACY` links still
  open) and adds one chip per filterable yes/no field and per option of a
  filterable choice field (`attr.<key>=<value>`). The map filters by slug
  and colours pins from the category's `colorKey`.
- Card line: "24 ساعة", `showOnCard` values, "بيوصّل" (at most two), else
  the district. Detail "تفاصيل": 24 h, delivery, then every field with a
  public value; values that aren't options are hidden from the public.
- Staff quick add: category tiles from data and fields from definitions
  (old values that aren't options show as "(قيمة قديمة)"); edits send only
  changed fields. Old persisted drafts migrate (type → category, the three
  fixed fields → attributes). `isOpen24Hours` is now sent for every
  category (from "24 ساعة" hours). The menu photo stays restaurant-only.
- **Not done:** owners can't edit category fields — `PATCH /owner/places`
  doesn't accept `attributes`, and adding it changes the owner contract in
  `security-policy.md` (needs approval). Owner screens use the category
  for icon, doctors and menu.

**Admin.** Categories module (list, edit, attributes with drag order,
options editor, preview of the form); the place form renders the
category's attribute fields from definitions, replacing
`RestaurantForm`/`PharmacyForm`/… (shared fields stay).
**Mobile.** Categories and icons from `/categories` (cached, with the six
built-ins as offline fallback); `colorKey` maps to existing category
accent tokens; staff quick add and owner screens render attribute inputs
from definitions; list filter chips from `filterable` definitions;
`PlaceCard` key attribute from `showOnCard`.

**Edge cases.** A definition deactivated with data present → hidden, data
kept. An option removed → existing values shown as-is to staff, hidden
from public. A place moved to another category → attributes not valid for
the new one are dropped (with a confirm in the admin). Old app filters by
`type` on a new category → returns nothing (acceptable; new categories
appear only in new app versions).

**Tests.** Migration on a dev copy (counts and sampled values equal);
attribute validator (every type, unknown keys, inactive defs); browse by
`category` and `attr.*`; legacy `type=` mapping; search keywords; compat
fields present in responses; admin form rendering (typecheck/build);
mobile helpers for dynamic fields.

**Acceptance.** Installed app (build 3 + current OTA) works unchanged
against the new API; a new category with two attributes can be created
in the admin and a place added to it from the new app version without a
deploy; search finds places by an option keyword.

**Deployment.** API + migration → admin → OTA. Old columns dropped only
in a later PR after M3.

## M1.3 Managed areas (ADR-015, 016, 032)

**Data.** `Area { id, slug (latin, unique), slugAr (unique), nameAr,
nameEn, lat, lng, radiusKm, status (COLLECTING | LIVE), launchedAt,
sort }`; `Place.areaId` (FK; backfilled; required for new places).

**Rules.** On create, `areaId` = the area whose radius contains the point
(nearest centre if several); if none: ADMIN may still save with an
explicit area, others get 400 `Outside every area`. Staff can change it.

**API**
| Method | Path | Roles | Notes |
| :--- | :--- | :--- | :--- |
| GET | `/areas` | public → LIVE only; staff → all | with category counts |
| GET | `/areas/resolve?lat&lng` | public | containing LIVE area, else nearest LIVE with distance, else `{ area: null }` |
| POST/PATCH | `/areas`, `/areas/:id` | ADMIN | status change logged |
| GET | `/areas/:id/coverage` | ADMIN | per category: places, verified, hours present, phone present |
| GET | `/area` (legacy) | public | returns the default live area (Faqous) for old apps |
| GET | `/places/browse?area=<slug>` | public | defaults to the legacy area when absent; non-LIVE areas only for staff |

**Public visibility.** All public lists, search, nearby and doctors only
return places in LIVE areas; staff tokens see collecting areas.
**Mobile.** Area store (persisted selection); resolve on launch from GPS
(or picker when denied); area switcher on home; "حواليك لسه مش في
منطقتك" screen with the live-area list. (Full consumer polish in M3.)
**Admin.** Areas module: list, create/edit, map preview of centre +
radius, status toggle with a coverage summary and confirm.

**Edge cases.** A place exactly between two areas → nearest centre. An
area switched back to COLLECTING → its places disappear from public
results (and, in M4, pages return 410/redirect). GPS far outside → nearest
live area offered with its distance.
**Tests.** Resolve (inside, overlap, outside, no live areas); backfill;
visibility by status and role; browse default area for old apps.
**Acceptance.** Faqous exists as LIVE with every place assigned; a second
area created as COLLECTING is invisible to the public app and visible to
staff.
**Deployment.** Migration with backfill (all current places → Faqous) →
API → admin → OTA. `PILOT_AREA_*` env kept only as the legacy default
until removed in M3.

**As built (API, 2026-12-10) — decisions beyond the plan above:**
- Areas are a cached table (60 s, cleared on write), like categories. The
  pilot area is seeded by the migration as `area_faqous` (LIVE) with the old
  `PILOT_AREA_*` defaults. `PILOT_AREA_ID` now only names the default area's
  slug; the other `PILOT_AREA_*` variables are no longer read.
- Lists are by `areaId`, not radius: browse and doctors take `?area=<slug>`
  (default: the legacy area). Public nearby, trending, reels and the
  `/places` list only return places in LIVE areas; staff tokens (now
  accepted on nearby and browse too) see all. A doctors list scoped to
  one clinic (`?placeId=` without `?area=`) uses that clinic's own area. `GET /places/:id` is not
  filtered (M4 decides 410/redirect).
- Create: the containing area (COLLECTING counts, so staff can survey
  before launch), nearest centre on overlap. An explicit `areaId` is taken
  when the point is inside some area, or from an ADMIN anywhere. Update: an
  explicit `areaId` from staff wins; a moved point follows its new
  containing area and keeps the old one if it lands outside all of them.
- `resolve` returns `{ area, inside, distanceKm }`; outside, `distanceKm` is
  to the nearest area's edge.
- Until M1.4's change log, area status changes go to the API log.
- The backfill moves every place into Faqous as planned and prints a
  NOTICE with how many lie outside its radius. The Cairo demo set now lives
  in a COLLECTING `demo-cairo` area (seed:demo creates it, `--remove`
  drops it when empty), so it never shows publicly; re-running seed:demo
  moves any existing demo rows there.

**As built (admin, 2026-12-10):**
- Areas module under Administration (ADMIN only): list (status, places,
  radius, first launch), create, edit. The slug is fixed after creation;
  new areas start COLLECTING. Coordinates accept Arabic digits and a pasted
  "lat, lng" pair.
- Map preview: a static Mapbox image of the circle and centre, with nearby
  areas in grey so overlaps show, plus an OpenStreetMap link. It uses the
  place form's `NEXT_PUBLIC_MAPBOX_TOKEN`; without a token, or when Mapbox
  refuses the image, it says so instead of showing a broken picture.
- Status panel on the edit page: coverage per category (places, verified,
  with hours, with phone, with shares) and a switch to LIVE or back to
  COLLECTING behind a confirmation that quotes those numbers.
- Not done: choosing a place's area in the admin place form (the API
  accepts `areaId`; the form still relies on the point).

**As built (app, 2026-12-10):**
- The selected area is persisted (`useAreaStore`); browse and doctors lists
  send it as `?area=` (a clinic's own doctors list doesn't).
- Launch decision, once per run (`startupArea` in `lib/areas.ts`): GPS
  inside a live area selects it (the app follows a traveller); otherwise
  the saved choice is kept; otherwise GPS outside every area shows "حواليك
  لسه مش في منطقتك" on home with the nearest area and its distance, plus
  the area list. Without a position and with one live area it is chosen
  for the user; with several, home asks them to pick. A failed resolve
  counts as no position.
- Area switcher: the area name on home opens `/areas` (place counts,
  distance when located; staff also see collecting areas, marked).
- Not changed: the map tab still shows places near the user's GPS, not
  the selected area.

## M1.4 Change log (ADR-022)

**Data.** `PlaceChange { id, placeId, actorId?, actorRole, source
(OWNER | STAFF | COLLECTOR | SYSTEM), field, oldValue JSONB, newValue
JSONB, createdAt, revertedAt?, revertedById?, needsReview (bool) }`,
indexed by `(placeId, createdAt)` and `(needsReview, createdAt)`.

**Requirements.** Every write path (staff create/update, owner PATCH,
hours, status override, attributes, doctors practice, photos) records one
row per changed field inside the same transaction. `phone`/`whatsapp`
changes by owners set `needsReview`. ADMIN can revert a change (writes a
new change row with source SYSTEM; refuses if the field changed again
since — 409). Override toggles are logged but not reviewable.

**API.** `GET /places/:id/changes` (ADMIN, REVIEWER read),
`GET /changes?needsReview=true` (ADMIN), `POST /changes/:id/revert`
(ADMIN), `POST /changes/:id/ack` (ADMIN).
**Admin.** Place page "History" tab; a "Phone changes to review" list
with ack/revert.
**Edge cases.** Bulk hours replace → one change row with old/new
schedules. Creation → one "created" row with the creator's source. Large values
(images arrays) stored as-is.
**Tests.** Each write path logs; revert happy path and conflict; owner
phone change flagged.
**Acceptance.** Editing a place from the owner app shows up in the admin
history with old → new, and revert restores it.

**As built (API, 2026-12-11) — decisions beyond the plan above:**
- Read access is ADMIN only: the plan's REVIEWER role does not exist yet
  (roles are USER, PLACE_OWNER, ADMIN, DATA_ENTRY).
- Sources: COLLECTOR for `fieldCollected` writes and every data-entry
  account (the field app), STAFF for admins, OWNER, SYSTEM for reverts.
- Attributes are logged per key (`attributes.<key>`); the legacy columns
  written alongside them aren't logged twice. Practices are logged on the
  clinic as `practice:<doctorId>` with fee, booking and hours.
- Verification (`verifiedAt`) is logged too. Not logged: likes/saves
  counters and place deletion (the history is deleted with the place).
- Not revertible (400): `created`, `categoryId`, `areaId`, `lat`/`lng`
  (moves carry other fields along), `verifiedAt`, the status override and
  practices. A revert checks no later change of the same field exists
  (409) and also closes a pending review. Ack adds `reviewedAt`/`reviewedBy`
  (not in the plan's data list).
- A superseded owner phone change can't be reverted (409) but can be
  acked, so the review queue can always be emptied.

**As built (admin, 2026-12-10):**
- History is its own page (`/entry/places/:id/history`), reached from an
  ADMIN-only "History" button on the place edit page, not a tab: the edit
  page is a single form with no tabs to hang it on.
- "Contact changes" under Administration lists owner phone/WhatsApp
  changes waiting for review, newest first, 25 per page, with Keep (ack)
  and Revert. Revert asks for confirmation first.
- Values are shown readably: hours one line per day, dates in the
  locale, links, photo counts, practices as fee and sessions, the status
  override as open/closed.
- A refused revert (409, 400) shows the reason as a toast; nothing
  changes on the page.

## M1.5 Ops baseline (ADR-031)

- **Sentry** in API (`@sentry/nestjs`), admin and website
  (`@sentry/nextjs`); environment and release tags; a `beforeSend` that
  strips `password`, `code`, phone numbers and auth headers. (App Sentry
  waits for M5's native build.)
- **Uptime:** external monitors on `https://api.hawaleak.com/health`
  (1-minute interval) and `https://hawaleak.com`, alerting the founder's
  phone.
- **Backups:** ~~a nightly job copies the newest `postgres-backup` dump to
  a private R2 bucket~~ — changed 2026-12-10: production runs on Neon, so
  backups are Neon's point-in-time restore (the `postgres-backup` sidecar
  only covers the unused bundled Postgres). A **monthly restore test**
  restores a Neon branch, compares counts, and is recorded in the runbook
  with the date.
- **Acceptance.** A deliberate test error appears in Sentry with no PII;
  stopping the API triggers a phone alert; a Neon branch restored from a
  past point has the expected `Place` count.

**As built (2026-12-10):**
- One setup for all three: `@hawaleak/utils` `sentryOptions()` +
  `scrubEvent()`. Errors only (`tracesSampleRate` 0); Sentry 11's
  `dataCollection` turns off user info, cookies, request bodies, DB values
  and stack-frame variables. The scrubber filters sensitive keys anywhere
  in the event, `key=value` secrets and phone numbers (Latin and
  Arabic-Indic digits) inside any text, and keeps only `user.id`.
- API: `src/instrument.ts` (first import in `main.ts`), `SentryModule` and
  `SentryGlobalFilter`, which reports unexpected errors only (no 4xx).
  `POST /health/sentry-test` (ADMIN) throws a deliberate 500 for the
  acceptance check.
- Admin and website: `instrumentation.ts` (server/edge, plus
  `onRequestError`), `instrumentation-client.ts`, a `global-error.tsx`; the
  admin's section error boundary reports too. The DSN and release are build
  args (`ADMIN_SENTRY_DSN`, `LANDING_SENTRY_DSN`, `SENTRY_RELEASE` = git
  sha; CD exports it). No source-map upload yet (needs a Sentry auth token
  in the build), so browser stack traces are minified.
- Without a DSN everything is off: local dev, tests and CI send nothing.
- Uptime monitors and the Sentry projects are set up by hand outside the
  repo; steps are in `deploy/vps/RUNBOOK.md` section 11.

## M1.6 Retire the owner web dashboard (ADR-010)

Remove `apps/web/dashboard`, its Docker service and Dockerfile, the
`dashboard.hawaleak.com` nginx server block and DNS record, CI steps, and
references in CLAUDE.md / AGENTS.md / `docs/ai/*` / product docs. One PR;
**Acceptance:** `docker compose config` valid, CI green, no remaining
references.

**As built (2026-12-10):**
- Removed from the repo: the app (23 files), its compose service, the CI
  dummy `.env`, the nginx server block (`deploy/vps/nginx/hawaleak.com.conf`
  and the disabled example), the lockfile importer, and the runbook steps
  (`.env`, DNS, certbot, the login check).
- Docs: README, CLAUDE.md / AGENTS.md ports, `docs/ai/context.md`,
  glossary, architecture ("dashboard gating"), security policy, features,
  use cases, product roadmap and the 3-month plan now say owners use the
  app's owner mode. ADRs and past plans keep their history.
- **On the server (by hand):** `docker compose up -d --remove-orphans`
  stops the old `web-dashboard` container. Then delete the
  `dashboard.hawaleak.com` block from the host nginx, run
  `certbot delete --cert-name …` only if it has its own certificate, and
  remove the DNS record.

## M1.7 Docs and policy

Update `docs/ai/architecture.md` (categories, areas, change log,
compatibility), `docs/ai/security-policy.md` (category/area admin
endpoints, change-log access, version gate), `docs/product/data-model.md`
(built statuses), and the application docs' statuses.

**As built (2026-12-10):**
- `docs/ai/architecture.md`: the API side of the version gate and
  `X-Client-Supports`, error reporting (Sentry), and the `change` schema
  file. Categories, areas and the change log were documented by their own
  PRs.
- `docs/ai/security-policy.md`: area and change-log endpoints, the Sentry
  test route, COLLECTING areas hidden from the public, change-log access
  (ADMIN only), and a "Version gate and error reports" section.
- `docs/product/data-model.md`: categories, areas, claim codes and
  co-owners listed as built.
- Application docs: what M1 built in the admin, app and website.
- Not changed: `docs/ai/context.md` still names the Faqous 3-month plan as
  "Current plan (rule)". Changing that rule needs the founder's approval.

## M1 exit criteria
- Installed apps work unchanged; the update screen is on phones.
- Six categories migrated with values intact; a new category needs no
  deploy.
- Faqous is a LIVE area; every place has an `areaId`; collecting areas are
  invisible to the public.
- Every edit is logged and revertable.
- Errors reach Sentry, downtime reaches the founder's phone, and a backup
  has been restored successfully.
- The owner web dashboard is gone.
