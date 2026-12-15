# Decisions (ADRs)

Approved decisions for Hawaleak's next stage (after the Faqous pilot),
made in the product-strategy discovery of Dec 2026 (ADR-001–013: strategy; ADR-014–025: applications; ADR-026–034: technical architecture). Each file records the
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

> **2026-12-10:** ADR-035–047 record the multi-product ecosystem track (all approved on 2026-12-10); see [`../architecture/`](../architecture/) and [`../plans/mobile-ecosystem-roadmap.md`](../plans/mobile-ecosystem-roadmap.md).

> **2026-12-11:** [ADR-048](./ADR-048.md) — "Mada" visual identity for the mobile app, shipped before the closed beta (approved).
>
> **2026-12-11:** [ADR-049](./ADR-049.md) — what usage analytics records (searches never linked to a phone), 90-day retention, opt-out switch (approved).

> **2026-12-15:** ADR-050–055 record the Business & Location track ([plan](../plans/bl-business-location.md), [audit](../architecture/business-location-audit.md)). **Approved 2026-12-15 (founder).** ADR-050 supersedes ADR-032 (PostGIS) and ADR-051 supersedes ADR-027 (search); ADR-052 adds buildings and indoor locations; ADR-053 implements and extends ADR-017/019; ADR-054 amends ADR-026; ADR-055 rules out external map-provider data.

Summary, open questions, recommendations and deferred features:
[`docs/product/strategy-next-stage.md`](../product/strategy-next-stage.md).
