# Business platform

Status: **architecture track, 2026-12-10.** Decisions: ADR-036 (Business
app), ADR-037 (Business Dashboard), ADR-038 (businesses, branches, roles),
ADR-040 (catalog with prices), ADR-046 (capabilities, proposed). Labels:
**EXISTING**, **PROPOSED**, **FUTURE**, **UNKNOWN**.

Related: [business lifecycle](./business-lifecycle.md) ·
[identity and access](./identity-access.md) ·
[backend domain architecture](./backend-domain-architecture.md) ·
[mobile ecosystem](./mobile-ecosystem.md) · [web platform](./web-platform.md)

## 1. What exists today

| Concept | Where | Status |
| :--- | :--- | :--- |
| **Place**: one physical location with a door, hours and contacts | `Place` in `apps/api/prisma/schema/place.prisma` | **EXISTING** |
| **Category** as data, with attribute definitions | `Category` + `AttributeDefinition` in `category.prisma` (M1.2, ADR-026); values in `Place.attributes` (JSONB, GIN index) | **EXISTING** |
| A capability flag on a category | `Category.supportsDoctors` turns the doctors feature on | **EXISTING** |
| Legacy per-type columns and the `PlaceType` enum | `place.prisma` (kept in sync for the six built-in categories, ADR-034) | **EXISTING**, compatibility only |
| Area, one per place | `Place.areaId` → `Area` (M1.3, ADR-032) | **EXISTING** |
| Doctors and their practices at clinics | `Doctor`, `DoctorPractice`, `PracticeHours` in `doctor.prisma` | **EXISTING** |
| Free-text "what they sell" | `Place.offerings` (searched) | **EXISTING** |
| Menu items and products with prices | `MenuItem`, `Product` tables in `place.prisma` | **EXISTING tables, unused**: no API module reads or writes them |
| Owners and what they edit | `BusinessMembership` (P1.4; ≤ 3 card-created members); `apps/api/src/modules/owner/` (contacts, photos, hours, open/closed override, doctors' fees). `PlaceOwner` is frozen, dropped in P1.7 | **EXISTING** |
| Owner insights ("see your customers") | — | Planned in roadmap M5 (ADR-007) |

A `Business` above a place and team memberships exist since P1.3/P1.4
(a place is a branch). There is no catalog API and no offers.

## 2. Target model (PROPOSED)

```mermaid
erDiagram
  Business ||--|{ Place : "branches (Place = branch)"
  Business }o--|| Category : "primary category"
  Business ||--o{ BusinessMembership : team
  Business ||--o{ BusinessCapability : "switched on"
  Category ||--o{ CategoryCapability : "enables by default"
  Place ||--o{ CatalogItem : "branch catalog (optional)"
  Business ||--o{ CatalogItem : "business catalog"
  CatalogItem ||--o{ CatalogVariant : variants
  CatalogItem ||--o{ CatalogAddon : "add-ons"
  Business ||--o{ Offer : offers
  Place ||--o{ Media : photos
```

- **Business.** **EXISTING** table (P1.3, P2.1): name and Arabic name,
  primary category, lifecycle status, verification status, hidden state,
  and when it was created and archived. It owns its branches and its
  team.
- **Branch = the existing `Place`.** No rename (ADR-034). A
  `Place.businessId` is added; every existing place gets a one-branch
  business in a migration. Places keep their public URLs, IDs and data.
- **Why not reuse `Place` for the business too?** A business with three
  branches would otherwise repeat its profile three times, and ownership,
  team and catalog would have no single owner.
- **Branch lifecycle** is separate from the business lifecycle
  ([business lifecycle](./business-lifecycle.md#branch-lifecycle)).

## 3. Business types and capabilities (PROPOSED, ADR-046)

Three different things, never mixed:

1. **Business type = category.** Pharmacy, restaurant, clinic and so on.
   **EXISTING** as data.
2. **Capability.** A feature with its own module, API and screens.
3. **Entitlement.** Whether a business may use a capability, for example
   by a paid plan. **FUTURE / UNKNOWN**: there is no monetisation yet
   (ADR-003).

| Capability | What it adds | Depends on | Status |
| :--- | :--- | :--- | :--- |
| `profile` | Name, contacts, photos, attributes (category definitions) | — | **EXISTING** (as Place fields + attributes) |
| `hours` | Weekly hours, exceptions, open/closed override | — | **EXISTING** |
| `doctors` | Doctors, specialties, fees, sessions | — | **EXISTING** (`supportsDoctors`) |
| `catalog` | Products/services with prices, categories, photos | — | **PROPOSED** (ADR-040) |
| `menu` | Catalog shown as a menu: sections, variants, add-ons | `catalog` | **PROPOSED** |
| `offers` | Time-limited offers on items or the business | `catalog` (for item offers) | **PROPOSED** |
| `ordering` | Customers order; business accepts | `catalog`, verified business | **PROPOSED** (ADR-042) |
| `delivery` | Orders delivered by Hawaleak riders | `ordering` | **FUTURE** |
| `availability` | In stock / out of stock | `catalog`; never medicine before legal review | **FUTURE** (ADR-040) |
| `memberships` | Gym membership plans, trainers, schedules | `catalog` | **FUTURE / UNKNOWN** (no gym data collected yet) |

Default templates (data, editable in the admin):

| Category | Capabilities switched on by default |
| :--- | :--- |
| Restaurant | profile, hours, catalog, menu, offers, ordering |
| Cafe | profile, hours, catalog, menu, offers |
| Pharmacy | profile, hours, catalog (non-medicine items only), offers |
| Clinic | profile, hours, doctors |
| Others | profile, hours, catalog |

Rules:

- **The API owns the list.** It returns each business's capabilities with
  the business. Apps render sections from that list and never check the
  category slug.
- **Dependencies are enforced** when a capability is switched on or off.
  Switching `catalog` off disables `ordering`, with a warning.
- **Branch-level capabilities** (e.g. only one branch takes orders) are a
  per-branch on/off for capabilities that allow it (`ordering`,
  `delivery`). **PROPOSED**, kept minimal.
- **No plugin system.** A new capability is a new module in the API, and
  it's added only when a real business needs it.

## 4. Catalog (PROPOSED, ADR-040)

- `CatalogItem`: business-level, with an optional per-branch override of
  price and whether it's listed. Fields: name/nameAr, description,
  section, price (piastres, integer), photo, active, and `kind`
  (`PRODUCT` | `SERVICE`).
- `CatalogVariant` (size, with its own price) and `CatalogAddon` (extra,
  with a price) belong to `menu`.
- Prices are integers in piastres, in EGP only. **UNKNOWN:** other
  currencies, though none is expected.
- Every price change goes to the change log
  ([backend domain architecture](./backend-domain-architecture.md#audit)).
- The unused `MenuItem` and `Product` tables are dropped in their own PR
  once nothing references them. Their `Float` prices aren't reused.
- **Medicine:** pharmacies can list non-medicine items (cosmetics,
  devices). The medicine sales guardrail stays; how a medicine is
  recognised needs a rule (**UNKNOWN**, legal review).

## 5. Team management

Memberships, roles and branch limits are defined in
[identity and access](./identity-access.md#3-business-roles-and-permissions-existing-p14).
Invitations go by phone number. An invited person who has no account
creates one when they accept. Invitations expire after 7 days.
**PROPOSED.**

## 6. Business operations (scope guard)

In scope over time: orders (ADR-042), offers, insights, notifications.
**Not** in scope: POS, accounting, payroll, purchasing, full inventory
(ERP). Inventory beyond simple availability is **FUTURE** and needs its
own decision.

## 7. Web and mobile responsibilities

| Task | Business app | Business Dashboard (web) | Super admin |
| :--- | :---: | :---: | :---: |
| Daily: hours, open/closed, orders, photos | ✓ primary | ✓ | — |
| Catalog bulk editing | ✓ | ✓ primary | — |
| Team and roles | ✓ | ✓ | view only |
| Insights | ✓ | ✓ richer tables | platform-wide |
| Verification, claims review, suspensions | — | — | ✓ |
| Categories, capability templates, areas | — | — | ✓ |

The API enforces the same permissions for both business apps; neither app
is trusted to hide what a role can't do.
