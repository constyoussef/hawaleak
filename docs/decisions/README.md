# Decisions (ADRs)

Approved decisions for Hawaleak's next stage (after the Faqous pilot),
made in the product-strategy discovery of Dec 2026 (ADR-001–013: strategy; ADR-014–025: applications; ADR-026–034: technical architecture; ADR-035–062: ecosystem, Business & Location and the 2026-12-16 decisions; ADR-064–074: Hawaleak AI). Each file records the
context, alternatives, decision and consequences. A decision changes only
through a new ADR that supersedes it — never by silent edits.

| ADR | Decision | Status |
| :--- | :--- | :--- |
| [ADR-001](./ADR-001.md) | Plan the next stage on top of the Faqous pilot | Approved |
| [ADR-002](./ADR-002.md) | Solo founder (with AI help) for 12 months | Approved |
| [ADR-003](./ADR-003.md) | 12-month goal: dominate a few areas | Approved |
| [ADR-004](./ADR-004.md) | Data supply: paid local collectors; no separate agent app | Approved |
| [ADR-005](./ADR-005.md) | Complete area = pilot 3 + daily needs; categories as data | Approved |
| [ADR-006](./ADR-006.md) | Shops only — no individual tradespeople | Approved |
| [ADR-007](./ADR-007.md) | Owner value: "see your customers" | Approved |
| [ADR-008](./ADR-008.md) | No customer accounts for now | Superseded by [ADR-039](./ADR-039.md) |
| [ADR-009](./ADR-009.md) | Website = public SEO directory | Approved |
| [ADR-010](./ADR-010.md) | Retire the owner web dashboard | Superseded by [ADR-037](./ADR-037.md) |
| [ADR-011](./ADR-011.md) | Flat businesses: no brands, chains or staff roles | Superseded by [ADR-038](./ADR-038.md) |
| [ADR-012](./ADR-012.md) | Up to ~3 co-owners per place (supersedes "one owner, new card replaces") | Superseded by [ADR-038](./ADR-038.md) |
| [ADR-013](./ADR-013.md) | Availability (stock / medicine) deferred | Partly superseded by [ADR-040](./ADR-040.md) |
| [ADR-014](./ADR-014.md) | One app for everyone (no separate owner/collector listing) | Superseded for owners by [ADR-036](./ADR-036.md) |
| [ADR-015](./ADR-015.md) | Areas as data; GPS picks the area, with a picker | Approved |
| [ADR-016](./ADR-016.md) | An area goes public only when complete | Approved |
| [ADR-017](./ADR-017.md) | Anonymous "المعلومة دي غلط؟" reports | Extended by [ADR-053](./ADR-053.md) |
| [ADR-018](./ADR-018.md) | Usage analytics with an anonymous install ID, in our own database | Approved |
| [ADR-019](./ADR-019.md) | Collector places: automatic checks + review queue | Extended by [ADR-053](./ADR-053.md) |
| [ADR-020](./ADR-020.md) | Collector pay: tracked in the app, paid outside | Approved |
| [ADR-021](./ADR-021.md) | Freshness of unclaimed places: paid re-check tasks | Approved |
| [ADR-022](./ADR-022.md) | Owner edits go live, with a change log | Approved |
| [ADR-023](./ADR-023.md) | Admin scope and a REVIEWER role | Amended by [ADR-041](./ADR-041.md) |
| [ADR-024](./ADR-024.md) | Collectors are app-only | Approved |
| [ADR-025](./ADR-025.md) | Website: Arabic at the root, English under /en | Approved |
| [ADR-026](./ADR-026.md) | Categories as definitions + JSONB attribute values | Amended by [ADR-054](./ADR-054.md) |
| [ADR-027](./ADR-027.md) | Search stays in code, scoped per area | Superseded by [ADR-051](./ADR-051.md) |
| [ADR-028](./ADR-028.md) | Background jobs: in-process scheduler | Approved |
| [ADR-029](./ADR-029.md) | Push notifications via Expo Push Service | Approved |
| [ADR-030](./ADR-030.md) | Website rendering: cached pages + live open status | Approved |
| [ADR-031](./ADR-031.md) | Operations: hosted free tiers + R2 backups | Approved |
| [ADR-032](./ADR-032.md) | Areas: centre + radius, no PostGIS; one area per place | Superseded by [ADR-050](./ADR-050.md) (PostGIS part) |
| [ADR-033](./ADR-033.md) | Photos: resize on the phone, optimise on the website | Approved |
| [ADR-034](./ADR-034.md) | API compatibility: additive changes + minimum version gate | Approved |
| [ADR-035](./ADR-035.md) | A multi-product ecosystem track, after M1 | Approved |
| [ADR-036](./ADR-036.md) | A separate Hawaleak Business app | Approved |
| [ADR-037](./ADR-037.md) | A Business Dashboard on the web, built later | Approved |
| [ADR-038](./ADR-038.md) | Businesses with branches; ownership separate from team roles | Approved |
| [ADR-039](./ADR-039.md) | Optional customer sign-in by phone | Amended by [ADR-075](./ADR-075.md) |
| [ADR-040](./ADR-040.md) | Catalog with prices now; availability later | Approved; extended by [ADR-059](./ADR-059.md) |
| [ADR-041](./ADR-041.md) | Platform roles: permission-based, added when needed | Approved |
| [ADR-042](./ADR-042.md) | In-app ordering with cash on delivery, delivered by Hawaleak riders | Superseded in part by [ADR-056](./ADR-056.md) |
| [ADR-043](./ADR-043.md) | Online business claims: card, shop photo or phone check | Approved |
| [ADR-044](./ADR-044.md) | The backend stays a modular monolith, with new domain modules | Superseded in part by [ADR-065](./ADR-065.md) (AI only) |
| [ADR-045](./ADR-045.md) | Sessions: refresh tokens, revocation and per-app audiences | Approved |
| [ADR-046](./ADR-046.md) | Business capabilities from category definitions | Amended by [ADR-058](./ADR-058.md) |
| [ADR-047](./ADR-047.md) | Independent mobile apps with a small set of shared packages | Approved |
| [ADR-048](./ADR-048.md) | "Mada" visual identity for the mobile app | Amended by [ADR-057](./ADR-057.md), [ADR-061](./ADR-061.md) |
| [ADR-049](./ADR-049.md) | What usage analytics records, for how long, and the opt-out | Approved |
| [ADR-050](./ADR-050.md) | PostGIS for points and nearby queries | Approved |
| [ADR-051](./ADR-051.md) | Search candidates from Postgres (full-text + trigram), ranking stays in code | Approved |
| [ADR-052](./ADR-052.md) | Buildings, entrances, floors and units | Approved |
| [ADR-053](./ADR-053.md) | Location verification, evidence and corrections | Approved |
| [ADR-054](./ADR-054.md) | Attribute definitions v2: rules, scope, searchability, versions | Approved |
| [ADR-055](./ADR-055.md) | No external map-provider data in canonical records | Approved |
| [ADR-056](./ADR-056.md) | Delivery requests start from businesses; riders are independent | Approved |
| [ADR-057](./ADR-057.md) | Each app takes its colours from its own logo | Approved |
| [ADR-058](./ADR-058.md) | Category worlds in the Consumer app | Approved |
| [ADR-059](./ADR-059.md) | Catalog for restaurants and cafés | Approved |
| [ADR-060](./ADR-060.md) | Plan of record: Delivery, Business and the consumer redesign in one order | Approved; amended by [ADR-076](./ADR-076.md) |
| [ADR-061](./ADR-061.md) | Multi-language support (Arabic and English) in every app, with a shared typed i18n package | Approved |
| [ADR-062](./ADR-062.md) | Account management: change password, account deletion, notification preferences | Approved |
| [ADR-063](./ADR-063.md) | Rider account deletion (ADR-062 Decision D) | Approved |
| [ADR-064](./ADR-064.md) | NestJS is the only backend the mobile apps talk to (AI included) | Approved |
| [ADR-065](./ADR-065.md) | A dedicated FastAPI service runs the AI agent | Approved; supersedes [ADR-044](./ADR-044.md) in part |
| [ADR-066](./ADR-066.md) | The AI service owns conversation data; NestJS owns identity | Approved |
| [ADR-067](./ADR-067.md) | One Postgres (Neon), a separate `ai` schema, roles, migrations and pools | Approved |
| [ADR-068](./ADR-068.md) | A dynamic multi-step agent with bounded autonomy | Approved |
| [ADR-069](./ADR-069.md) | The agent reaches app data only through tools | Approved |
| [ADR-070](./ADR-070.md) | Responses stream as SSE through NestJS | Approved |
| [ADR-071](./ADR-071.md) | Foreground-only location for the AI | Approved |
| [ADR-072](./ADR-072.md) | Docker Compose on the existing VPS, with new `ai` and `redis` services | Approved |
| [ADR-073](./ADR-073.md) | A native Python agent runtime first | Approved |
| [ADR-074](./ADR-074.md) | AI access, retention and the medicine rule | Approved; deliberate exception to [ADR-049](./ADR-049.md) |
| [ADR-075](./ADR-075.md) | Passwordless sign-in: email code (Resend), Google and Apple, for consumers and owners | Approved |
| [ADR-076](./ADR-076.md) | Ordering track moves ahead of plan-limits (catalog core, orders with cash, shop inbox, push, rider hand-off) | Approved |

> **2026-12-10:** ADR-035–047 record the multi-product ecosystem track (all approved on 2026-12-10); see [`../architecture/`](../architecture/) and [`../plans/mobile-ecosystem-roadmap.md`](../plans/mobile-ecosystem-roadmap.md).

> **2026-12-11:** [ADR-048](./ADR-048.md) — "Mada" visual identity for the mobile app, shipped before the closed beta (approved).
>
> **2026-12-11:** [ADR-049](./ADR-049.md) — what usage analytics records (searches never linked to a phone), 90-day retention, opt-out switch (approved).

> **2026-12-15:** ADR-050–055 record the Business & Location track ([plan](../plans/bl-business-location.md), [audit](../architecture/business-location-audit.md)). **Approved 2026-12-15 (founder).** ADR-050 supersedes ADR-032 (PostGIS) and ADR-051 supersedes ADR-027 (search); ADR-052 adds buildings and indoor locations; ADR-053 implements and extends ADR-017/019; ADR-054 amends ADR-026; ADR-055 rules out external map-provider data.

> **2026-12-16:** ADR-056–060 record the founder's decisions of that day: delivery from businesses with independent riders (056), a palette per app from its logo (057), category worlds (058), catalog for restaurants and cafés (059) and the order of work (060). They supersede or amend ADR-042, 046 and 048 and the BL4 catalog answer; see each file.

> **2026-12-16:** ADR-064–074 record the Hawaleak AI architecture ([specification](../architecture/hawaleak-ai/README.md)): NestJS stays the only backend the apps call (064); AI runs in its own FastAPI service (065, supersedes ADR-044 in part); AI owns its conversation data in an isolated `ai` schema on the same Neon Postgres (066, 067); a bounded multi-step agent that reaches app data only through tools (068, 069); SSE through NestJS (070); foreground-only location (071); Docker Compose with new `ai` and `redis` services (072); a native Python runtime (073); and signed-in-only access with conversations kept until the user deletes them, a deliberate exception to ADR-049 (074). **Approved 2026-12-16 (founder).** Implementation waits for approval of the specification and a step in the ADR-060 order.

> **2026-12-18:** [ADR-076](./ADR-076.md) — the founder chose "ordering track first". It proposes moving ordering ahead of Business M4 (plan-limits), amending ADR-060, with a catalog core from ADR-059. **Approved 2026-12-19** with every suggested answer. Plan: [`ordering-plan.md`](../plans/ordering-plan.md).

Summary, open questions, recommendations and deferred features:
[`docs/product/strategy-next-stage.md`](../product/strategy-next-stage.md).
