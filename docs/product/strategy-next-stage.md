# Strategy: the next stage (after the Faqous pilot)

Status: **Product strategy, application scope and technical architecture
approved (2026-12-03).** The detailed implementation plan comes next; no
implementation starts until it is approved. Application scope:
[`docs/applications/`](../applications/README.md). Architecture:
[`docs/architecture/system-overview.md`](../architecture/system-overview.md).
Implementation: [`docs/implementation/roadmap.md`](../implementation/roadmap.md)
(milestones M0–M6; M0 and M1 planned in full).

The decisions themselves, with context and alternatives, are ADRs in
[`docs/decisions/`](../decisions/README.md). This page keeps the
categories apart: **approved decisions**, **confirmed requirements**,
**recommendations** (not approved), **open questions**, **assumptions**
and **deferred features**. Nothing below "Recommendations" is a
requirement.

## Approved decisions

| # | Decision | ADR |
| :--- | :--- | :--- |
| 1 | Plan the next stage on top of the pilot; reopen baseline decisions only with a concrete reason | [001](../decisions/ADR-001.md) |
| 2 | Solo founder with AI help for 12 months | [002](../decisions/ADR-002.md) |
| 3 | 12-month goal: dominate a few areas (Faqous + nearby cities); revenue waits | [003](../decisions/ADR-003.md) |
| 4 | Paid local collectors in staff mode, paid per verified place; no separate agent app | [004](../decisions/ADR-004.md) |
| 5 | A complete area = pharmacies, clinics/doctors, restaurants + labs/radiology, groceries, bakeries, repair shops; categories become data | [005](../decisions/ADR-005.md) |
| 6 | Shops only; no individual tradespeople | [006](../decisions/ADR-006.md) |
| 7 | Owners keep data fresh because they see their customers (aggregate stats) | [007](../decisions/ADR-007.md) |
| 8 | No customer accounts | [008](../decisions/ADR-008.md) |
| 9 | Website = public SEO directory | [009](../decisions/ADR-009.md) |
| 10 | Retire the owner web dashboard | [010](../decisions/ADR-010.md) |
| 11 | Flat businesses: no brands, chains or staff roles | [011](../decisions/ADR-011.md) |
| 12 | Up to ~3 co-owners per place (supersedes one-owner claims) | [012](../decisions/ADR-012.md) |
| 13 | Availability (stock, medicine) deferred | [013](../decisions/ADR-013.md) |
| 14 | One app for everyone (no separate owner/collector listing) | [014](../decisions/ADR-014.md) |
| 15 | Areas as data; GPS picks the area, with a picker | [015](../decisions/ADR-015.md) |
| 16 | An area goes public only when complete | [016](../decisions/ADR-016.md) |
| 17 | Anonymous "المعلومة دي غلط؟" reports | [017](../decisions/ADR-017.md) |
| 18 | Usage analytics with an anonymous install ID, own database | [018](../decisions/ADR-018.md) |
| 19 | Collector places: automatic checks + review queue | [019](../decisions/ADR-019.md) |
| 20 | Collector pay tracked in the app, paid outside | [020](../decisions/ADR-020.md) |
| 21 | Unclaimed places kept fresh by paid re-check tasks | [021](../decisions/ADR-021.md) |
| 22 | Owner edits go live, with a change log | [022](../decisions/ADR-022.md) |
| 23 | Admin scope and a REVIEWER role | [023](../decisions/ADR-023.md) |
| 24 | Collectors are app-only | [024](../decisions/ADR-024.md) |
| 25 | Website: Arabic at the root, English under /en | [025](../decisions/ADR-025.md) |
| 26 | Categories as definitions + JSONB values | [026](../decisions/ADR-026.md) |
| 27 | Search stays in code, scoped per area | [027](../decisions/ADR-027.md) |
| 28 | Background jobs: in-process scheduler | [028](../decisions/ADR-028.md) |
| 29 | Push via Expo Push Service | [029](../decisions/ADR-029.md) |
| 30 | Website: cached pages + live open status | [030](../decisions/ADR-030.md) |
| 31 | Ops: Sentry, uptime checks, R2 backups | [031](../decisions/ADR-031.md) |
| 32 | Areas: centre + radius, no PostGIS; one area per place | [032](../decisions/ADR-032.md) |
| 33 | Photos: resize on the phone, optimise on the website | [033](../decisions/ADR-033.md) |
| 34 | API compatibility: additive changes + minimum version gate | [034](../decisions/ADR-034.md) |

**Baseline kept from the pilot** (ADR-001): one Expo app with consumer,
staff and owner modes; NestJS modular monolith on one PostgreSQL
database; admin (Next.js); VPS hosting; OTA for JS-only changes; the
guardrails in [`vision.md`](./vision.md) (no delivery, no medicine sales,
never invented data, verified contributions, local before broad).

**Surfaces after ADR-010:** the mobile app, the admin, the website.

## Confirmed requirements (follow from the decisions)

- Success is measured **per area**: share of real places covered, hours
  accuracy (weekly phone sample), owner claims, repeat usage.
- Collectors: area assignment, pay per **verified** place, QA/spot-checks,
  GPS-at-door + photo evidence, duplicate detection, performance in the
  admin. No continuous or background location, no QR.
- New categories must not require a code release per category.
- Every listing is a place with a door, a location and hours; no
  personal numbers published.
- Owners see **aggregate** demand only (views, calls, WhatsApp,
  directions, searches) — never who.
- A weekly owner reminder → push notifications → **one new store build**
  (plan it to carry all pending native changes).
- The consumer app works fully without sign-in; the default `rating`
  is never shown as a real rating.
- Website: indexable place pages and area×category pages, fresh open-now
  status (per view or very short cache), no thin pages (minimum number of
  real places before an area×category page is published), structured
  data, sitemaps, canonical URLs, Arabic and English URLs; no web
  accounts.
- A place can have up to ~3 owner accounts; a new card adds a co-owner;
  staff can remove an owner.

## Changes to already-built work

- **#17 (merged) / #18 (open):** one `ownerId` and "a new card replaces
  the owner" → owner list, "a new card adds a co-owner", admin "remove
  owner", new warning wording (ADR-012).
- **`apps/web/dashboard`:** to be removed with its Docker service, nginx
  site, DNS record and doc references (ADR-010).
- **Per-type columns and forms:** to be replaced by categories as data
  (ADR-005; design pending).
- **Single env-configured area:** replaced by managed areas (ADR-015).
- **DATA_ENTRY admin access:** removed (ADR-024); REVIEWER added (ADR-023).
- **Security policy:** role matrix and collector/owner rules change
  (ADR-022–024).

## Recommendations (not yet approved)

- A slight ranking boost for fresh, owner-maintained places (ADR-007).

## Open questions (for the next phases)

- Collectors: pay rates, spot-check sample rate, staleness thresholds.
- Launch coverage targets per category for an area to go live.
- Push permission timing for owners (when to ask).
- Order and timing of the next cities.
- When to start validating monetisation (owner subscriptions, promoted
  placement).

## Assumptions (not confirmed)

- Small local owners in the target cities manage their business from a
  phone, not a computer (basis for ADR-010).
- Part-time collectors can be found and paid per place in each city.
- Google search is a meaningful acquisition channel for local queries in
  these cities (basis for ADR-009).

## Deferred features (out of the 12-month scope)

- Customer accounts and everything that needs them: reviews, Ask Around,
  live crowd reports, loyalty points, synced favourites.
- Product/medicine availability (any stock information).
- Individual tradespeople (service-area listings).
- Brands/chains and staff roles inside a place.
- Leisure categories (cafes, gyms, barbers) and general retail/products,
  unless an area needs them to feel complete.
- Monetisation features.
- The owner web dashboard.
