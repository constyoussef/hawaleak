# Business & Location Intelligence — Phase 0 audit

Status: **audit only (2026-12-15).** No application code was changed. This
page answers "what exists today, what's missing, and what conflicts with
approved decisions" for the Business & Location Intelligence brief. The
plan that follows it (Phase 1) needs the founder's decisions in §8 first.

Labels: **EXISTS** (built, file given), **APPROVED-UNBUILT** (an approved
ADR or plan, no code), **GAP** (neither), **CONFLICT** (the brief asks for
something an approved ADR or the current plan rules out).

---

## 1. Repository architecture (as built)

| Layer | What | Notes |
| :--- | :--- | :--- |
| API | NestJS modular monolith, Prisma 7, one PostgreSQL (Neon) | ADR-044. Modules under `apps/api/src/modules/`: area, auth, business, categories, changes, claims, crowd (empty), doctors, health, jobs, owner, places, plan, targets, transfers, uploads, usage, users |
| Mobile | `apps/mobile`, Expo SDK 57, expo-router; consumer + staff (field collection) + owner modes | Arabic-only, inline strings |
| Mobile scaffolds | `apps/mobile-business`, `apps/mobile-delivery` | P4.0 inert shells, no API calls yet |
| Admin | `apps/web/admin`, Next.js, next-intl ar/en | Staff console |
| Website | `apps/web/landing`, Next.js | Marketing only; place pages are M4 |
| Packages | types, utils, tokens, ui, api-client, auth-core | |

Authorization: platform roles → permissions in
`apps/api/src/modules/auth/permissions.ts`, enforced by `PermissionGuard`
(fails closed). Business-scoped calls go through `BusinessAccess`
(`business/business-access.service.ts`: `require`, `requirePlace`,
`placeFilter`), which checks active membership, role permission and the
branch limit (`MembershipBranch`). Refusals are 404.

## 2. Domain inventory vs. the brief

| Brief domain | Status | Where / what |
| :--- | :--- | :--- |
| Business vs branch | **EXISTS** | ADR-038. `Business` (`prisma/schema/business.prisma`) above `Place`; every `Place` is a branch (`Place.businessId`, nullable until P1.7). Branch-level hours, contacts, photos, status (`BranchStatus`), doctors. |
| Memberships, roles, branch-limited roles | **EXISTS** | `BusinessMembership`, `MembershipBranch`, `BusinessInvite`; `business-permissions.ts` |
| Business lifecycle & publication | **EXISTS** | `lifecycle.ts`; publication is computed (area LIVE + branch ACTIVE/TEMP_CLOSED + business ACTIVE, not hidden), `area.service.ts` `PUBLISHED_PLACE*` |
| Business identity verification | **EXISTS** | `Business.verification` (UNVERIFIED/PENDING/VERIFIED/REJECTED). It verifies the *business*, not its location. |
| Claims (card + online with photo/GPS/EXIF evidence, phone check) | **EXISTS** | ADR-043; `claims/`, `ClaimRequest`; admin `/reviews`. Already separate from location verification. |
| Ownership transfer | **EXISTS** | `transfers/`, `OwnershipTransfer` |
| Audit log | **EXISTS** | `AuditEvent` (security actions); `PlaceChange` (every field change of a place, revert, `needsReview` queue) — ADR-022 |
| Categories + attributes | **EXISTS (partial vs brief)** | ADR-026: `Category`, `AttributeDefinition` (BOOL/CHOICE/MULTI_CHOICE/NUMBER/TEXT, filterable, showOnCard, sort, active), values in `Place.attributes` JSONB with GIN index, validated in the API. Admin editor exists. Missing vs brief: required, validation rules, searchable flag, business/branch scope, DATE type, schema version. |
| Category capabilities | **APPROVED** | ADR-046 (capabilities from category definitions) |
| Areas | **EXISTS** | ADR-015/016/032: `Area` = centre + radius, COLLECTING/LIVE; one `areaId` per place |
| Location (point) | **EXISTS (minimal)** | `Place.lat/lng` (Float), `address/addressAr`, `district`. No governorate/city/street/building no./landmark fields, no accuracy, no location source. |
| Buildings, entrances, floors, units | **GAP** | Nothing in schema or docs. Clinics in Egyptian buildings are described in free-text `address`. |
| Location verification (evidence-based) | **GAP / APPROVED-UNBUILT** | `Place.verifiedAt` (a timestamp set by staff `POST /places/:id/verify`), `collectedAt/collectedBy/source`. ADR-019 (collector GPS-at-door ≤50 m + photo + review queue) is approved for M2, not built. |
| Location history | **EXISTS** | `PlaceChange` logs `lat`/`lng`/`address` changes with actor, source, old/new, revert. No "reason" or "approved by" for location specifically. |
| Community corrections ("المعلومة دي غلط؟") | **APPROVED-UNBUILT** | ADR-017 (anonymous, rate-limited, never auto-applies → admin queue). M2/M3. No model, no endpoint; admin `/reports` is a stub. |
| Duplicate detection | **EXISTS (partial)** | `business/drafts.service.ts` `findDuplicates`: 150 m bounding box + in-code trigram name similarity ≥ 0.4, or phone match. Used for owner drafts only. Staff quick-add uses `GET /places/nearby` client-side; **place create has no server-side duplicate check.** |
| External references / ingestion | **GAP** (and see CONFLICT §5) | No provider ids, no import jobs. |
| Map provider | **EXISTS (display only)** | Mobile: Mapbox (`@rnmapbox/maps`, `EXPO_PUBLIC_MAPBOX_TOKEN`, `src/lib/mapbox.ts`), list fallback without a token. Admin: Mapbox Static Images preview, `NEXT_PUBLIC_MAPBOX_TOKEN`. **No server-side provider calls at all**; no geocoding. |
| Directions | **EXISTS** | `apps/mobile/src/lib/directions.ts`: hands off to Apple Maps / `geo:` / Google Maps URL. No in-app routing, no road distance or ETA shown (correct per brief). |
| Products / services | **APPROVED-UNBUILT** | ADR-040: catalog with prices now, availability later, medicine excluded. Free-text `Place.offerings` is searched today. Legacy `MenuItem`/`Product` tables: `MenuItem` names are searched; `Product` unused. |
| Search | **EXISTS** | ADR-027: in-code. `places/search.ts` (`normalizeText` — alef/ta-marbuta/ya unification, diacritics, tatweel, Arabic-Indic digits, `ال` strip; trigram fuzzy ≥4 chars), `browse.ts` ranking: match tier (name > category > offering > district) → open now → distance → rating → name. Synonyms come from category keywords and attribute option keywords. |
| Open now | **EXISTS** | `PlaceHours`, `PlaceHoursException`, owner override; computed in Africa/Cairo |
| Admin dashboard | **EXISTS** | categories, areas, reviews (claims), transfers, changes, usage, targets, plans, entry/places, entry/qa (missing hours/phone, unverified, stale >30 d). No map pin picker (lat/lng are number fields). |
| Business dashboard | **APPROVED** | Owner mode in `apps/mobile` exists; Hawaleak Business app (ADR-036) is P4.1 (approved 2026-12-12); web Business Dashboard (ADR-037) later. |

## 3. Current ERD (location-relevant part)

```
Area 1──* Place *──1 Category 1──* AttributeDefinition
            │  └─ attributes JSONB (values by key)
Business 1──* Place (branch)      Business 1──* BusinessMembership *──* Place (MembershipBranch)
Place 1──* PlaceHours, PlaceHoursException, PlaceChange, ClaimCode, ClaimRequest, PlaceOwner (legacy, P1.7)
Place 1──* DoctorPractice *──1 Doctor ; DoctorPractice 1──* PracticeHours
Place 1──* MenuItem, Product (legacy), CrowdUpdate (unused), Appointment (unused)
User ── collectedBy / actor / reviewer / claimant / member
```

Location lives directly on `Place` (lat, lng, address, addressAr, district,
areaId). There is no separate Location, Building or Entrance entity.

## 4. API inventory (summary)

Full route list per module was surveyed; the location-relevant ones:

| Route | Access | Notes |
| :--- | :--- | :--- |
| `GET /places/nearby` | public (LIVE areas) / staff | raw SQL, spherical law of cosines over every row, `radiusKm` 0.1–50 |
| `GET /places/browse` | public / staff | area-scoped list + search `q` + attribute filters; loads ≤1000 candidates per request, ranks in memory |
| `GET /areas/resolve` | public | containing area, else nearest |
| `POST /places`, `PATCH /places/:id`, `POST /places/:id/verify` | staff (`places.write`) | create assigns `areaId` from the point |
| `PATCH /owner/places/:id` | place owner | name/type/**location stay staff-only** (Sprint 5 decision) |
| `GET /businesses/duplicates`, `POST /businesses` | signed-in USER/PLACE_OWNER, behind `ONLINE_CLAIMS` | owner drafts with location |
| `GET /places/qa`, `/places/qa/summary` | staff | data quality lists |
| `GET /changes`, `POST /changes/:id/revert|ack` | admin | change log, owner-phone review queue |

## 5. Conflicts with approved decisions and the current plan

These need a founder decision before any plan; per `docs/ai/context.md` they
can't be worked around silently.

1. **Current plan (rule).** The Faqous plan (`docs/product/plan-3-months-faqous.md`)
   runs to Jan 2027; the team is in Sprint 6 / closed beta, with P4.1 and
   P7.0 as approved exceptions. Nothing in this brief is in the plan. The
   approved roadmap after the pilot is M2 → M6 plus the ecosystem track
   (ADR-035, sequential, solo builder ADR-002).
2. **ADR-032 — "Areas: centre + radius, no PostGIS".** The brief asks for
   PostGIS, geography points and GiST indexes. Adopting it needs a new ADR
   that supersedes ADR-032.
3. **ADR-027 — "Search stays in code, scoped per area".** The brief asks to
   evaluate Postgres FTS and pg_trgm. ADR-027's own trigger to move is
   *measured per-area latency*; nothing has been measured yet.
4. **External ingestion vs. "don't copy Google Maps" (plan rule) and
   "never show invented data".** Field-collection standard: *"Don't copy
   data from Google Maps (their terms forbid it). Facebook pages can be a
   lead, never a source: confirm on site."* A Google Places import
   pipeline contradicts this. To my understanding (to confirm against the
   current terms before any work): Google Maps Platform lets you keep
   `place_id` indefinitely but not place content, and lat/lng only
   briefly. OSM data is ODbL, so a canonical database mixing it in becomes
   a derivative database with share-alike obligations. Mapbox
   permanent-geocoding storage is a separate paid product.
5. **ADR-013/040 — availability.** Stock/availability is explicitly
   "later" and excludes medicine until a legal review. The brief's
   available/unavailable/unknown model is fine as a *design*, but is not
   approved to build.
6. **ADR-017 (corrections) and ADR-019 (collector verification)** already
   decide part of what the brief calls "community corrections" and
   "location verification". They're approved for M2/M3. The brief's
   versions should implement and extend these ADRs, not run alongside
   them.

## 6. Gaps (true GAPs, not covered by any ADR)

1. **Indoor / building model.** No building, entrance, floor or unit.
   This is the gap with the most value for Faqous: clinics and labs sit on
   upper floors of shared buildings, and the "GPS at the door" pin is the
   *entrance*, not the clinic.
2. **Structured address.** Only free-text address and `district`.
   Governorate and city come from `Area`; no landmark field (landmarks
   matter in Egyptian directions).
3. **Location provenance on the point.** No `locationSource`,
   `accuracyM` or "verified-by-evidence" state for the location itself.
   The staff form *captures* `accuracyM` from GPS but it isn't stored on
   the place; claim evidence stores its own accuracy.
4. **Location verification state.** Separate from `Business.verification`
   and from `verifiedAt` (which means "facts re-checked", not "pin
   confirmed").
5. **Attribute definition features.** required, validation rules,
   searchable, business-vs-branch scope, DATE, versioning.

## 7. Defects and risks found during the audit (independent of the brief)

| # | Finding | Where | Severity |
| :--- | :--- | :--- | :--- |
| D1 | `CreatePlaceDto.lat/lng` only `@IsNumber()` — no range check (‑90..90 / ‑180..180) | `places/dto/create-place.dto.ts:46` | Medium (staff-only input, but bad pins break nearby/area) |
| D2 | **No index on `Place.lat/lng`.** `findNearby` computes `acos(...)` for every row in the table; ADR-032 assumed "lat/lng indexes" | `place.prisma`, `places-discovery.service.ts:59` | Low today (hundreds of rows), grows linearly |
| D3 | Public `POST /places/:id/like` and `/save` have no guard and no throttle | `places.controller.ts:187,194` | Medium (counter inflation) |
| D4 | Place create has no server-side duplicate check (only owner drafts do) | `places.service.ts` vs `drafts.service.ts:86` | Medium (field collection at scale, ADR-019 needs it) |
| D5 | Admin place search uses Prisma `contains`, not `normalizeText` — Arabic variants (أ/ا, ة/ه) miss | `places.service.ts:78` | Low |
| D6 | ADR-027's per-area in-memory search cache isn't built; browse loads up to 1000 rows per request | `places-discovery.service.ts:137` | Low today |
| D7 | Doc drift: `mobile-ecosystem-roadmap.md` header "Not started", `p4-0-app-scaffolds.md` "waiting for review", `business-platform.md:5` calls ADR-046 "proposed" | docs | Low |
| D8 | Admin can't drop or drag a pin; staff app has no manual pin adjust — a bad GPS fix can only be fixed by typing numbers | `SharedPlaceFields.tsx:47`, `QuickAddForm.tsx` | Medium for location accuracy |

## 8. Decisions needed before Phase 1

1. **Timing.** Does any of this start before the Week 13 review (Jan 2027),
   or is it input to the next plan? (Plan rule.)
2. **PostGIS (ADR-032).** Recommendation: **don't adopt yet.** Fix D2 with a
   `(lat, lng)` btree index + bounding-box prefilter (no extension, no
   ADR change). Adopt PostGIS, through a new ADR, when areas need drawn
   borders or a measured query is slow. Prisma can't model `geography`
   natively (it would be an `Unsupported` column + raw SQL everywhere).
3. **Search (ADR-027).** Recommendation: **keep in code**; add the
   per-area latency check ADR-027 already calls for, and fix D5.
4. **External data.** Recommendation: **no Google Places or OSM import
   into canonical data.** If wanted, a *lead list* (staff see "there may
   be a pharmacy here", then confirm on site) stores no provider content,
   which matches the existing field rule. A provider-adapter layer has no
   consumer today (no server-side map calls), so it would be speculative.
5. **Building / indoor model.** Recommendation: **yes, small and
   additive**, as the first real feature: optional `Building` (point,
   address, landmark, name) and on `Place`: `buildingId?`, `floor?`
   (number + label), `unit?`, `entranceLat/Lng?`, `entranceNote?`,
   `accessNotes?`, `landmark?`, `locationAccuracyM?`, `locationSource?`.
   Street-level shops need none of it. Needs its own ADR.
6. **Location verification + corrections.** Recommendation: build them
   **as ADR-017 + ADR-019** (M2), extended with a location-verification
   state (UNVERIFIED/PENDING/VERIFIED/DISPUTED) and an evidence table;
   reuse `PlaceChange` for history (add reason/approver) rather than a
   second history table.
7. **Attributes.** Recommendation: extend `AttributeDefinition` (required,
   validation, searchable, scope, DATE, version) in a new ADR that amends
   ADR-026; no EAV.
8. **Catalog / availability.** Recommendation: follow ADR-040 / the
   ecosystem P3 plan; nothing new from this brief until then.
9. **Defects D1–D8.** Recommendation: fix D1, D3, D5 now as a small
   hardening PR (inside the current rules, no ADR needed); D2 alongside;
   D4/D8 with ADR-019 work.

### Decided (founder, 2026-12-15)

| # | Decision |
| :--- | :--- |
| 1 | **Timing:** replaces current work. The P4.1/P7.0 release-prep PR (#128) is already merged; further P4/P7 development pauses, recorded in the plan file. |
| 2 | **PostGIS: yes** → new ADR superseding ADR-032 (geography point, SRID 4326, GiST, `ST_DWithin`). |
| 3 | **Full-text search: yes** → new ADR superseding ADR-027 (Postgres FTS + pg_trgm, Arabic normalisation kept). |
| 4 | **External data: not at all.** No Google/OSM import, no provider adapters. Canonical data stays field-collected or owner-supplied. |
| 5 | **Indoor: full hierarchy** — Area → Building → Entrance(s) → Floor → Unit as tables, ready for floor plans later; all optional for street shops. |
| 6 | **Verification: implement ADR-017 + ADR-019, extended** — location verification state (UNVERIFIED/PENDING/VERIFIED/DISPUTED), evidence table, correction reports into the admin queue; history reuses `PlaceChange` (+ reason, approver). |
| 7 | **Attributes: all four extensions** — required + validation rules, searchable flag, business vs branch scope, DATE type + schema versioning (new ADR amending ADR-026). |
| 8 | **Catalog only, per ADR-040** — branch-level products/services with prices, service and product discovery; no availability states. |
| 9 | **Reviewer:** ADMIN only, through new permissions (`location.review`, `corrections.review`) that a future role can be given. |
| 10 | **Hardening PR now:** lat/lng range validation, throttle like/save, Arabic-normalised admin search. The plain lat/lng index is dropped (PostGIS replaces it). |
| 11 | **Order:** hardening → PostGIS + location/indoor model → verification & corrections → attributes → FTS search + catalog discovery; UI for admin/owner/consumer ships with each phase. |

## 9. What Phase 1 would contain (once §8 is decided)

Target ERD, ADRs (indoor location; location verification extending
017/019; attribute definitions amending 026; and PostGIS/search/ingestion
only if decided differently), API contracts (all additive per ADR-034),
permission matrix rows (who sets entrance/floor: staff yes; owners
*propose*, never self-verify), migration plan (additive columns, nullable;
no backfill needed), and a test plan. The architecture doc files the brief
lists would be created then; this audit is the first.
