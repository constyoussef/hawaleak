# BL: Business & Location track (detailed plan)

Status: **approved 2026-12-15** by the founder, with ADR-050 to ADR-055
(direction: [audit §8](../architecture/business-location-audit.md#decided-founder-2026-12-15);
open questions answered below). Each numbered part is its own PR into
`dev`.

Inputs:
- [Phase 0 audit](../architecture/business-location-audit.md): what exists, the gaps and the defects.
- ADRs:
  - [050](../decisions/ADR-050.md) PostGIS
  - [051](../decisions/ADR-051.md) search
  - [052](../decisions/ADR-052.md) buildings
  - [053](../decisions/ADR-053.md) verification
  - [054](../decisions/ADR-054.md) attributes
  - [055](../decisions/ADR-055.md) no provider data
- Builds on ADR-015/016 (areas), 017/019 (reports, review queue), 022 (change log), 026 (categories), 034 (additive API), 038 (business/branch), 040 (catalog), 041 (permissions), 043 (claims), 046 (capabilities).

## Position in the plan

- **Change 2026-12-16 (founder), [ADR-060](../decisions/ADR-060.md):** the pause
  below is lifted. Delivery phases and Business milestones resume now, beside
  this track, without touching search or location code. The catalog is built
  once (Business M5 is BL4c).
- **Change 2026-12-16 (founder), [ADR-059](../decisions/ADR-059.md):** BL4's
  catalog also covers restaurants and cafés (menus with sizes and add-ons).
  Pharmacies stay off.
- This track **replaces current work** (founder, 2026-12-15). P4.1's repo work and P7.0 are merged (#128); their remaining founder steps (store listings, flags) may continue. Further P4/P7 development **pauses** until this track ends.
- The Faqous closed beta keeps running. Every API change is additive (ADR-034). The consumer app changes ship by OTA where JS-only.
- **Launch date.** The public launch stays before Ramadan on today's features (Q1); the track (about 11 to 13 weeks) continues behind it.

## What is reused, extended, introduced, deprecated

| | Items |
| :--- | :--- |
| **Reused as is** | Business/branch (`Business`, `Place`), memberships and `BusinessAccess`, claims and evidence storage, ownership transfer, `AuditEvent`, `PlaceHours`, doctors, areas, usage analytics, jobs runner |
| **Extended** | `Place` (location fields, building links, verification state, `searchText`); `Area` (governorate/city names); `PlaceChange` (`reason`, `approvedById`, `evidenceId`); `AttributeDefinition` (rules, scope, searchable, visibility, DATE, versions); `Category` (`schemaVersion`); `Business` (`attributes`); `findDuplicates` (used for staff creates too); search (`search.ts` keeps the normaliser and ranking) |
| **Introduced** | PostGIS + `pg_trgm`; `Building`, `BuildingEntrance`, `BuildingFloor`, `BuildingUnit`; `LocationEvidence`; `CorrectionReport`; `CatalogItem`, `BranchCatalogItem`; permissions `location.review`, `corrections.review`, `buildings.write`, `catalog.edit` |
| **Deprecated** | In-memory candidate loading for search (after the cut-over); the spherical-cosine SQL in `findNearby`; the legacy `MenuItem`/`Product` tables (dropped in their own PR once the catalog replaces their reads, per ADR-040) |
| **Out of scope** | Provider imports and adapters (ADR-055), availability/stock (ADR-040), collector pay and collector areas (ADR-020/024, M2), floor plans, routing and ETA |

## Target ERD

```
Area 1─* Building 1─* BuildingEntrance
               1─* BuildingFloor 1─* BuildingUnit
Area 1─* Place (branch) *─0..1 Building / BuildingFloor / BuildingUnit / BuildingEntrance
Business 1─* Place ; Business.attributes JSONB ; Place.attributes JSONB
Category 1─* AttributeDefinition (rules, scope, searchable, visibility, versions)
Place|Building|BuildingEntrance 1─* LocationEvidence (append-only)
Place 1─* CorrectionReport (anonymous) ─0..1 LocationEvidence
Place 1─* PlaceChange (+ reason, approvedById, evidenceId)
Business 1─* CatalogItem 1─* BranchCatalogItem *─1 Place
geo: geography(Point,4326) generated on Place, Building, BuildingEntrance (GiST)
```

## Parts

Rough sizes assume one builder with AI help (ADR-002).

### BL0: Hardening (PR #137, approved 2026-12-15)

Range-check lat/lng on place and draft DTOs, rate-limit public like and
save, and make admin place search Arabic-aware. No schema change.
Branch `fix/api-place-hardening`.

### BL1: PostGIS and the location model (about 3 to 4 weeks)

1. **Spike: PostGIS + Prisma.** Prove that a generated `geography` column round-trips through `prisma migrate deploy` and the CI drift check. Move CI and the compose `postgres` service to `postgis/postgis` and align the major version with Neon (18). If the spike fails, use the trigger-maintained fallback (ADR-050).
2. **Migration: extensions + `Place.geo`.** `CREATE EXTENSION postgis`, the `geo` column and its GiST index. Apply to the Neon `dev` branch first. Production needs the founder's go-ahead plus a Neon branch backup.
3. **Spatial queries.** Port `findNearby` (KNN + `ST_DWithin`) and the spatial half of `findDuplicates` to SQL, with sphere maths (`use_spheroid = false`) so distances match the in-code haversine. Add `GET /places/in-bounds?bbox=` for the map viewport (max 0.5° span, `truncated` flag). Same response shapes; old-vs-new parity tests on fixed fixtures; index use checked at ~5,000 rows. **Stays in code (founder, 2026-12-15):** area containment and `/areas/resolve` (a few cached rows, no index benefit), and per-row distances on already-loaded lists (browse, reels, doctors, claim evidence) until BL4 moves browse candidates to SQL.
4. **Location fields on `Place`.** Owners may edit `landmark` and `accessNotes` directly (founder, 2026-12-15); street, building number and the pin stay staff-only. Structured address (`street`, `buildingNumber`, `landmark`), `accessNotes`, `locationSource`, `locationAccuracyM` (the staff form already captures it), `locationStatus`, `locationVerifiedAt/ById` and `locationVersion`. Existing rows are backfilled as `LEGACY` and `UNVERIFIED`. Add governorate and city names to `Area`.
5. **Buildings (ADR-052).** The four tables, `buildings.write` (staff), CRUD under `/buildings`, a nearby-building check (25 m), and the `navigation` field on place responses. Building and BuildingEntrance get their location-state columns (status, source, accuracy, verified at/by, version) here with defaults only, no transitions (founder, 2026-12-15); BL2.1 no longer adds them. Two PRs: BL1.5a schema + API, BL1.5b admin.
6. **UI.** The admin map picker uses `mapbox-gl` (new admin dependency, approved by the founder 2026-12-15; client-only, loaded on the map pages). Three PRs: BL1.6a admin, BL1.6b staff + owner, BL1.6c consumer; release order API → admin → one mobile OTA.
   - Admin: an interactive map pin picker for place, building and entrance, replacing the typed lat/lng; building pages.
   - Staff app: drag-to-adjust pin after the GPS fix; optional "in a building" step (pick or create building, floor, unit, entrance).
   - Consumer app: floor, unit, entrance and landmark on the profile; directions go to `navigation`.
   - Translation keys in `messages/en.json` + `ar.json` for the web apps.

### BL2: Verification and corrections (about 3 weeks)

Five PRs: BL2a schema + location service, BL2b collector checks + server duplicate check, BL2c public reports + owner proposals, BL2d admin queues, BL2e mobile. Founder answers (2026-12-15): collector places stay published while pending; badge "verified" for VERIFIED and "approximate" only for DISPUTED or accuracy over 50 m; reports use the install ID only when analytics is on; evidence photos 90 days, correction reports 180 days after closing (ADR-053 amendment).

1. **Schema.** `LocationEvidence` and `CorrectionReport`, plus the new `PlaceChange` columns. (Location-state columns on `Building` and `BuildingEntrance` already exist from BL1.5.)
2. **Location service.** One service applies an accepted proposal in a single transaction, guarded by `locationVersion` (409 if it changed). It writes `PlaceChange` with the reason, approver and evidence.
3. **Collector checks (ADR-019).** On `fieldCollected` create: GPS within 50 m, photo, phone, hours, and a **server-side duplicate check** (fixes audit D4). The place gets `PENDING` and goes to the review queue.
4. **Corrections (ADR-017).** Public `POST /places/:id/reports`: no login, throttled per IP and install ID, no personal data. Location kinds create evidence.
5. **Owner proposals.** `POST /owner/places/:id/location-proposals` (owner mode) and the business-scoped equivalent (`branch.edit`). It creates `OWNER_PIN` evidence only.
6. **Review.**
   - Admin "Location" queue: evidence + corrections, accept, reject, mark disputed, per-place evidence history. Permissions `location.review` and `corrections.review` (ADMIN).
   - Dispute rule: new evidence more than 50 m from a `VERIFIED` pin.
7. **Consumer UI.** The "المعلومة دي غلط؟" sheet with a map pin for the proposed spot. The badge shows "verified location", or "approximate" when the location is unverified, disputed, or `locationAccuracyM` is over 50 m. Data quality gets new issues: unverified location, disputed, missing entrance for in-building places.

### BL3: Attributes v2 (about 2 weeks)

Three PRs: BL3a API + data migration, BL3b admin, BL3c mobile. Founder answers (2026-12-15): `lab` and `supermarket` are created inactive and switched on in the admin when collection starts; required fields are enforced only for app versions that declare support (`X-Client-Supports: attribute-rules`), older apps save and the place is flagged in data quality. Breaking definition edits go through a preview + publish step; values are never rewritten.

1. Schema: the `AttributeDefinition` fields, `DATE`, `Category.schemaVersion`, `Business.attributes`, and `attributesVersion` on places and businesses.
2. Zod rule schemas in `@hawaleak/types`, used by the API, the admin and the apps.
3. Validation for required fields, rules and scope on staff, owner and business saves. Owners can edit attribute values.
4. Admin: rules editor, scope/visibility/searchable, and the versioned publish with a dry-run report. Data quality gets "incomplete attributes".
5. Define the lab and supermarket categories (ADR-005) as data. This needs the founder's field list per category (Q3).

### BL4: Search and catalog discovery (about 3 weeks)

Five PRs: BL4a index columns, BL4b SQL engine + ranking + golden queries, BL4c catalog, BL4d catalog discovery, BL4e UI; then a cut-over PR after the founder reviews parity on dev. Founder answers (2026-12-15): distance compared in 500 m bands (then verified, freshness, completeness); the golden list uses filtered anonymous search words from the dev branch, shown to the founder before commit; catalog on for labs and supermarkets only (restaurants keep menu photo + menu items, pharmacies off). Capabilities start minimal: `Category.capabilities` with `catalog`.

1. Migration: `pg_trgm`, `Place.searchText`, `Place.aliases`, generated `searchVector`, GIN indexes. Reindex job; hooks on place, category, attribute and catalog writes.
2. SQL candidate retrieval behind `SEARCH_ENGINE=memory|sql` (default `memory`). Ranking order per ADR-051.
3. Golden-query suite, built from top and zero-result searches (usage analytics) plus hand-written Arabic, English, mixed and typo cases. Cut over when both engines pass.
4. **Catalog (ADR-040, `business-platform.md` §4).**
   - `CatalogItem` (business-level, `PRODUCT` | `SERVICE`, price in piastres) and `BranchCatalogItem` (listed / price override).
   - Permission `catalog.edit` (business roles OWNER, ADMIN, EDITOR, branch-limited for BRANCH_MANAGER). Price changes are logged.
   - Discovery: `browse?q=` matches item and service names through `searchText`. `browse?service=<itemId>` lists the branches offering it.
   - **No availability states.** Catalog is off for the pharmacy category (capability, ADR-046) until the medicine rule is decided.
   - This absorbs the catalog part of ecosystem P3.
5. UI:
   - Owner mode: catalog editor.
   - Admin: catalog view per business.
   - Consumer app: services and products on the profile; a "who offers X" result group.

### BL5: Quality (throughout, closing pass at the end)

Unit and integration tests, regression run, typecheck, lint, builds, and
migration verification on a fresh database and on a copy of the dev
branch. Then a field check in Faqous: 20 places re-visited, entrance and
floor confirmed.

Seven parts (BL5a gap tests and a public-leak test, BL5b migrations from zero and rollback rehearsal, BL5c real-data check on a temporary Neon dev branch, BL5d security review, BL5e staging rehearsal and production runbook, BL5f field check, BL5g docs). Founder answers (2026-12-15): the field check passes with at least 18 of 20 navigation targets within 15 m of the real door, the right entrance in every multi-business building, no wrong floors and a quick-add median under 60 s; the founder does it. The rehearsal runs on staging, which first has to be brought back in step with `dev` (its last migration is from 7 Oct).

## API contracts (all additive, ADR-034)

| Route | Access | Part |
| :--- | :--- | :--- |
| `GET /places/in-bounds?bbox=minLng,minLat,maxLng,maxLat&category=` | public (LIVE) / staff | BL1 |
| Place responses gain `navigation`, `building{}`, `floor{}`, `unit{}`, `entrance{}`, `landmark`, `accessNotes`, `location{status, verifiedAt, accuracyM}` | | BL1, BL2 |
| `GET/POST/PATCH /buildings`, `/buildings/:id/entrances`, `/floors`, `/units`; `GET /buildings/nearby` | staff `buildings.write` | BL1 |
| `POST /places/:id/reports` | public, throttled | BL2 |
| `POST /owner/places/:id/location-proposals`; `POST /businesses/:id/branches/:placeId/location-proposals` | owner / `branch.edit` | BL2 |
| `GET /platform/location/queue`, `POST /platform/location/evidence/:id/{accept,reject}`, `POST /platform/location/:type/:id/dispute`, `GET /platform/corrections`, `POST /platform/corrections/:id/{resolve,dismiss}` | `location.review` / `corrections.review` | BL2 |
| `PATCH /categories/:id/attributes/:attrId` (new fields); `POST /categories/:id/publish-version` (dry-run + apply) | `categories.manage` | BL3 |
| `GET/POST/PATCH /businesses/:id/catalog`, `PUT /businesses/:id/branches/:placeId/catalog/:itemId` | `catalog.edit` | BL4 |
| `GET /places/browse?service=` | public | BL4 |

Exact DTOs are written in each part's PR description. New error strings
on the web apps get translation keys in both languages.

## Permission matrix (new rows)

| Action | ADMIN | DATA_ENTRY | Owner / Business OWNER, ADMIN | BRANCH_MANAGER (own branches) | EDITOR | Public |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Set or move a location, entrance, floor or unit directly | ✓ | ✓ (own collections; goes to review) | ✗ | ✗ | ✗ | ✗ |
| Edit landmark and access notes directly (logged, revertable, ADR-022) | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| Propose a location change | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ (reports only) |
| Approve or reject evidence, mark disputed | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| File a correction report | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (throttled) |
| Manage buildings | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Edit attribute values (scope-checked) | ✓ | ✓ | ✓ | ✓ (branch scope) | ✓ | ✗ |
| Edit attribute definitions and versions | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Edit catalog | ✓ | ✗ | ✓ | ✓ (branch listing and price) | ✓ | ✗ |

Every business-scoped call goes through `BusinessAccess` (404 on refusal).
Client-sent business or branch ids are never trusted.
`docs/ai/security-policy.md` is updated in BL2.

## Migration strategy

- Additive only: new tables, nullable columns, and columns with defaults. No column is dropped or renamed. `lat`/`lng` stay the written truth.
- Extensions first (BL1.2, BL4.1), on Neon `dev`, then CI, then production with a Neon branch backup and the founder's go-ahead.
- Backfills are SQL inside the migration: `locationSource = LEGACY`, `locationStatus = UNVERIFIED`, `attributesVersion = 1`, `searchText` built by a job after deploy (the `memory` engine serves until then).
- Each migration has a rollback note in `apps/api/prisma/rollback/` (existing convention).
- `MenuItem`/`Product` are dropped in a separate later PR, per ADR-040.

## Testing strategy

- **Unit (Jest v29):** DTO validation; rule schemas (zod); the location service (accept, reject, 409 on a stale version, history rows); dispute rule; navigation target; normaliser parity; ranking order; permission checks per role, including that an owner can't approve.
- **Integration on real Postgres + PostGIS** (extends the `usage.integration.spec.ts` pattern, local throwaway database only):
  - radius and KNN order
  - viewport queries
  - several businesses in one building
  - standalone shop
  - entrance-preferred navigation
  - duplicate candidates
  - FTS and trigram recall on the golden queries
  - concurrent accepts (two transactions, one 409)
- **Regression:** the full existing suite stays green. No test is weakened or deleted.
- **Live:**
  - API curl tests on Neon `dev`
  - admin flows in a browser
  - staff and owner flows on a device (TestFlight / internal build)
  - one field day in Faqous

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Prisma drift with PostGIS generated columns | BL1.1 spike first; trigger fallback |
| Search regressions | `SEARCH_ENGINE` switch + golden suite before cut-over |
| Field collection slowed by indoor/attribute steps | Optional second step; at most 3 required fields per category; time the quick-add on site |
| One admin can't keep up with the review queues | Queue counts on the dashboard; permissions ready for a REVIEWER (ADR-041) |
| Beta disruption | Additive API, OTA-only app changes where possible, flags for new consumer UI |

## Founder answers (2026-12-15)

| # | Question | Answer |
| :--- | :--- | :--- |
| Q1 | Launch | **Launch on time** before Ramadan on today's features; the track continues behind it (additive API, OTA) |
| Q2 | Neon production extensions | **Yes**, `postgis` (BL1.2) and `pg_trgm` (BL4.1), each after a Neon branch backup, applied on `dev` first; the founder is told right before each production step |
| Q3 | Lab and supermarket fields | **Drafted by the builder, approved by the founder** before they are created; at most 3 required per category |
| Q4 | Mobile translation | **Keep Arabic-only inline strings** in the mobile apps; web apps get keys in both languages |

## Original open questions

- **Q1: Launch.** Launch before Ramadan on today's features while this track continues, or move the launch after BL2 or BL4?
- **Q2: Neon production.** OK to enable `postgis` and `pg_trgm` on production at BL1.2 and BL4.1 (after a branch backup)?
- **Q3: Categories.** Which fields are required for labs and supermarkets (BL3.5)? A draft list will be proposed for review.
- **Q4: Mobile translation.** The mobile app is Arabic-only with inline strings, while the web apps use `messages/*.json`. Keep that for mobile in this track?
