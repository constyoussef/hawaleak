# Hawaleak ecosystem overview

Status: **architecture track, written 2026-12-10.** Product decisions are
in ADR-035–043 (approved) and ADR-044–047 (proposed). This track runs
**after M1**; the approved roadmap
([`docs/implementation/roadmap.md`](../implementation/roadmap.md)) is not
changed by it, and M2–M6 get re-planned around it before they start
([ADR-035](../decisions/ADR-035.md)).

Every statement below is labelled:

- **EXISTING**: verified in the repository on 2026-12-10.
- **PROPOSED**: an architecture recommendation in this track.
- **FUTURE**: planned, not for the next phases.
- **UNKNOWN**: needs a product decision or investigation.

Related: [mobile ecosystem](../architecture/mobile-ecosystem.md) ·
[business platform](../architecture/business-platform.md) ·
[business lifecycle](../architecture/business-lifecycle.md) ·
[identity and access](../architecture/identity-access.md) ·
[delivery platform](../architecture/delivery-platform.md) ·
[web platform](../architecture/web-platform.md) ·
[backend domain architecture](../architecture/backend-domain-architecture.md) ·
[security and governance](../architecture/security-and-governance.md) ·
[roadmap](../plans/mobile-ecosystem-roadmap.md)

## Vision

Hawaleak grows from a local discovery app into a set of products around
the same local businesses: people **find** them (Consumer), businesses
**run** their presence and, later, their orders (Business), and riders
**deliver** those orders (Delivery). Accurate local data stays the core:
the guardrail "never show invented data" stays in force.

## Products and surfaces

```mermaid
flowchart LR
  subgraph Mobile
    C[Hawaleak Consumer<br/>apps/mobile<br/>EXISTING]
    B[Hawaleak Business<br/>apps/mobile-business<br/>PROPOSED]
    D[Hawaleak Delivery<br/>apps/mobile-delivery<br/>FUTURE]
  end
  subgraph Web
    L[Landing / website<br/>apps/web/landing<br/>EXISTING]
    A[Super admin<br/>apps/web/admin<br/>EXISTING]
    BD[Business Dashboard<br/>new app<br/>PROPOSED]
  end
  API[(Hawaleak API<br/>NestJS modular monolith<br/>apps/api — EXISTING)]
  C --> API
  B --> API
  D --> API
  L --> API
  A --> API
  BD --> API
```

| Product | Users | Status | Purpose |
| :--- | :--- | :--- | :--- |
| Hawaleak Consumer | Anyone nearby | **EXISTING** (`apps/mobile`, store id `com.hawaleak.app`) | Discover places, open now, contact them. **PROPOSED:** order from a business (ADR-042), signing in only then (ADR-039). |
| Hawaleak Business | Owners, managers, staff | **PROPOSED** (ADR-036) | Manage businesses, branches, catalog and prices, offers, team, and (later) orders. Grows from today's owner mode (`apps/mobile/src/app/owner/`). |
| Hawaleak Delivery | Delivery riders | **FUTURE** (ADR-042) | Availability, assigned tasks, pickup and drop-off, status updates, proof of delivery, history. |
| Landing website | Public, search engines | **EXISTING** (`apps/web/landing`) | Marketing today; the SEO directory is roadmap M4 (ADR-009). |
| Super admin | Hawaleak staff | **EXISTING** (`apps/web/admin`) | Places, categories, areas, users, change log, claims and draft review, business lifecycle, ownership transfers (P2). **PROPOSED:** moderation, an audit log viewer (ADR-041). |
| Business Dashboard | Owners and staff on desktop | **PROPOSED, built later** (ADR-037) | The Business app's workspace on the web. The placeholder `apps/web/dashboard` (8 pages that only print a title) is still removed in M1.6. |

Collectors (paid field staff, ADR-004/024) keep the consumer app's staff
mode (`apps/mobile/src/app/staff/`). **UNKNOWN:** whether they later move
to the Business app.

## Product boundaries

- **Consumer stays a discovery app first.** Ordering is one flow inside
  it, not a redesign into a shop. Browsing never requires an account
  (ADR-039).
- **Business is not an ERP, POS or accounting system.** Initial scope:
  profile, branches, catalog with prices, offers, media, team, insights.
  Orders arrive with the ordering phase; inventory and availability are
  later (ADR-040).
- **Delivery serves riders, not customers.** Customers see delivery status
  inside Consumer; riders never browse places.
- **Super admin and Business Dashboard never share access.** Separate apps,
  navigation and token audiences; owning a business grants no platform
  permission (ADR-038, ADR-041).
- **Guardrails that stay:** no medicine sales or prescriptions; never show
  invented data; verified contributions. The "no delivery operations"
  guardrail is **replaced** by ADR-042.

## How the products interact

```mermaid
sequenceDiagram
  participant Cu as Customer (Consumer app)
  participant API as Hawaleak API
  participant Bu as Business (Business app)
  participant Ri as Rider (Delivery app)
  Cu->>API: browse places, catalog and prices (no account)
  Cu->>API: sign in by phone, place order (cash on delivery)
  API->>Bu: new order notification
  Bu->>API: accept / reject order
  API->>API: create delivery task, dispatch
  API->>Ri: task offered / assigned
  Ri->>API: picked up → delivered (+ proof)
  API->>Cu: status updates
```

This flow is **PROPOSED** (ADR-042); no ordering, dispatch or rider code
exists today.

## Current versus future

| Capability | Today | In this track |
| :--- | :--- | :--- |
| Discovery, search, open-now, contact | **EXISTING** | Kept; consumer work continues in its own milestones |
| Categories as data, areas | **EXISTING** (M1.2, M1.3) | Base for capabilities ([business platform](../architecture/business-platform.md)) |
| Owner mode: hours, contact, photos, open/closed override | **EXISTING** | Moves to the Business app |
| Ownership by printed claim card, up to 3 co-owners | **EXISTING** (`ClaimCode` creating `BusinessMembership`s since P1.4; `PlaceOwner` frozen, dropped in P1.7) | Online claims **EXISTING** since P2 (ADR-043), behind the `ONLINE_CLAIMS` flag |
| Change log with revert | **EXISTING** (M1.4, `PlaceChange`) | Extended into a general audit log |
| Businesses with branches, team roles | **EXISTING** (P1.3, P1.4; lifecycle states, owner drafts and ownership transfers since P2; no Business app yet) | Business app in P4 (ADR-038) |
| Catalog with prices, offers | — | **PROPOSED** (ADR-040) |
| Customer accounts | — | **PROPOSED**, optional (ADR-039) |
| Ordering, cash on delivery | — | **PROPOSED** (ADR-042) |
| Riders, dispatch, proof of delivery | — | **FUTURE** (ADR-042) |
| Availability / stock | — | **FUTURE**, medicine excluded (ADR-040) |
| Online payment | — | **FUTURE / UNKNOWN** provider |

## Business model considerations

- Revenue is not part of the approved 12-month goal (ADR-003). Ordering
  and delivery create natural options (delivery fees, commissions,
  business subscriptions), all **UNKNOWN** and undecided.
- Cash on delivery means cash handling and reconciliation become
  operations work: **UNKNOWN** who collects, settles and audits it.
- One builder (ADR-002, kept): every product added is maintained by the
  same person. The roadmap orders work to keep that load sane.

## Open questions

Tracked in the [roadmap](../plans/mobile-ecosystem-roadmap.md#open-questions):
rider employment and pay, delivery zones and fees, cancellations and
refused cash orders, the online payment provider, customer data
retention, the phone-verification (OTP) provider, and when to revisit
one builder.
