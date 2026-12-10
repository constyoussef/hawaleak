# Backend domain architecture

Status: **architecture track, 2026-12-10.** Decision: ADR-044 (modular
monolith with new domain modules, proposed). Builds on ADR-026
(categories as data), ADR-028 (in-process jobs), ADR-034 (additive API).
Labels: **EXISTING**, **PROPOSED**, **FUTURE**, **UNKNOWN**.

Related: [system overview](./system-overview.md) ·
[identity and access](./identity-access.md) ·
[business platform](./business-platform.md) ·
[business lifecycle](./business-lifecycle.md) ·
[delivery platform](./delivery-platform.md) ·
[security and governance](./security-and-governance.md)

## 1. Today's backend (EXISTING)

**Stack:**

- NestJS 11 API (`apps/api`) on one PostgreSQL database via Prisma 7.
- The schema is split per domain in `apps/api/prisma/schema/*.prisma`:
  `user`, `place`, `category`, `area`, `doctor`, `owner`, `change`.
- Migrations live in `apps/api/prisma/migrations/`. Production is on
  Neon; migrations are applied by `prisma migrate deploy` per release.
- Deployed as one Docker container (`apps/api/Dockerfile`).

**Modules** (`apps/api/src/modules/`):

| Module | Owns | Main routes |
| :--- | :--- | :--- |
| `auth` | Sign-in, JWT, role guard, phone normalisation | `/auth/login`, `/auth/owner/login`, `/auth/owner/claim` |
| `users` | Staff accounts | `/users`, `/users/staff` |
| `places` | Places, hours, discovery (browse, nearby, search, trending, reels), QA, likes/saves | `/places/*` |
| `categories` | Category and attribute definitions | `/categories/*` |
| `area` | Managed areas, area resolution, coverage | `/area`, `/areas/*` |
| `doctors` | Doctors and practices | `/doctors/*` |
| `claims` | Claim codes, owner list/removal | `/places/:id/claim-code`, `/places/:id/owners` |
| `owner` | Owner-scoped edits of their places | `/owner/places/*` |
| `changes` | Change log of place data, revert, review queue (M1.4) | `/places/:id/changes`, `/changes/*` |
| `uploads` | Presigned R2 uploads | `/uploads/presign` |
| `crowd` | Pilot crowd reports | `/crowd` |
| `health` | Liveness, DB check, Sentry test | `/health` |

Cross-cutting pieces:

- The version-gate middleware (`common/app-version.middleware.ts`).
- Sentry (`src/instrument.ts`).
- Throttling on the auth routes.

There is no event bus, no job scheduler yet (ADR-028 is planned) and no
soft delete.

## 2. Target modules (PROPOSED)

```mermaid
flowchart TB
  subgraph Identity
    ID[identity: users, sessions, OTP]
    PA[platform-access: platform roles, permissions]
  end
  subgraph Business
    BIZ[businesses: Business, lifecycle, capabilities]
    MEM[memberships: roles, branch limits, invites, ownership transfer]
    PL[places = branches · EXISTING]
    CAT[catalog: items, variants, offers]
    CLM[claims: codes · EXISTING + requests, evidence, review]
  end
  subgraph Discovery
    DISC[discovery · EXISTING in places]
    AREA[area · EXISTING]
    CATS[categories · EXISTING]
  end
  subgraph Commerce
    ORD[ordering: orders, cash]
    DEL[delivery: riders, tasks, dispatch, proof]
  end
  subgraph Platform
    AUD[audit: change log · EXISTING + audit events]
    NOT[notifications: push, OTP messages]
    MED[media: uploads · EXISTING + private evidence]
    ANA[analytics: events, insights]
    MOD[moderation: reports, holds]
  end
  MEM --> ID
  BIZ --> MEM
  PL --> BIZ
  CAT --> BIZ
  CLM --> MEM
  ORD --> CAT
  ORD --> ID
  DEL --> ORD
  BIZ -.events.-> AUD
  ORD -.events.-> NOT
  DEL -.events.-> NOT
```

| Module | Responsibilities | Owns (tables) | Depends on | Status |
| :--- | :--- | :--- | :--- | :--- |
| identity | Accounts, passwords, OTP, sessions, refresh tokens | `User`, `Session`/`RefreshToken`, `OtpChallenge` | — | `auth`/`users` **EXISTING**; sessions **PROPOSED** (ADR-045) |
| platform-access | Platform roles and permissions | `PlatformRole`, `PlatformRolePermission`, `PlatformStaff` | identity | **PROPOSED** (ADR-041) |
| businesses | Business record, lifecycle, verification, publication inputs, capabilities | `Business`, `BusinessCapability`, `CategoryCapability` | memberships, categories | **PROPOSED** (ADR-038, 046) |
| memberships | Roles, branch limits, invitations, ownership transfer | `BusinessMembership`, `MembershipBranch`, `Invitation`, `OwnershipTransfer` | identity | **PROPOSED** |
| places (branches) | Location, hours, attributes, branch lifecycle | `Place`, `PlaceHours`, `PlaceHoursException` | businesses | **EXISTING** (+ `businessId`, branch status) |
| claims | Card codes; online claim requests, evidence, review | `ClaimCode` (EXISTING), `ClaimRequest`, `ClaimEvidence`, `ReviewHistory` | memberships, media | **EXISTING** + **PROPOSED** |
| catalog | Items, variants, add-ons, offers | `CatalogItem`, `CatalogVariant`, `CatalogAddon`, `Offer` | businesses | **PROPOSED** (ADR-040) |
| discovery | Public search and browse | none (reads places, catalog via their services) | places, catalog, area | **EXISTING** (inside `places`) |
| ordering | Orders, status, cash amounts | `Order`, `OrderItem`, `OrderStatusHistory`, `CustomerAddress` | catalog, identity | **PROPOSED** (ADR-042) |
| delivery | Riders, tasks, dispatch, assignments, proof, locations | `RiderProfile`, `DeliveryTask`, `DeliveryAssignment`, `DeliveryStatusHistory`, `DeliveryProof`, `RiderLocation` | ordering (events) | **FUTURE** |
| notifications | Push tokens, push sending, OTP messages | `PushToken`, `NotificationLog` | identity | **FUTURE** (ADR-029, roadmap M5) |
| media | Public uploads (EXISTING), private evidence/proof uploads | `MediaObject` (private only) | — | **EXISTING** + **PROPOSED** |
| audit | Place change log (EXISTING), audit events for status/membership/claims/admin actions | `PlaceChange` (EXISTING), `AuditEvent` | — | **EXISTING** + **PROPOSED** |
| analytics | Usage events, owner insights | `AnalyticsEvent` (ADR-018) | — | **FUTURE** (roadmap M3/M5) |
| moderation | Reports, holds on content | `Report`, `ModerationHold` | businesses, places | **FUTURE** (roadmap M2/M3) |

The `crowd` module and the unused `MenuItem`, `Product` and
`Appointment` tables are pilot leftovers. They are reviewed for removal
in their own PR, not reused.

## 3. Data model: entity inventory

Each entity the brief lists, and how it's covered:

| Entity | Existing model that could serve | Decision |
| :--- | :--- | :--- |
| User | `User` | **Reuse.** The single global `role` is phased out behind memberships and platform roles |
| Business | none (`Place` is one location) | **New**: a business owns its branches, team and catalog. **EXISTING** since P1.3 (no catalog yet) |
| BusinessType | `Category` | **Reuse**: the category is the type (ADR-026) |
| BusinessMembership | `PlaceOwner` (owners only, per place) | **New**, per business with a role. **EXISTING** since P1.4; `PlaceOwner` rows were migrated, are frozen, and are dropped in P1.7 |
| Branch | `Place` | **Reuse**: a Place is a branch; add `businessId`, branch status |
| BranchMembership | — | **New** as `MembershipBranch` (limits a membership to branches); not a second membership kind |
| Role / Permission | `UserRole` enum | **New** for platform (`PlatformRole` → permissions). Business roles are a fixed enum + permission map in code (custom roles **FUTURE**) |
| BusinessCapability | `Category.supportsDoctors` (one flag) | **New** table; `supportsDoctors` becomes the `doctors` capability |
| BusinessVerification | `Place.verifiedAt`, `entryStatus` | **New** status fields on `Business`; place fields stay for data quality |
| ClaimRequest / ClaimEvidence | `ClaimCode` (cards) | **New** (online claims); cards stay |
| ReviewHistory | `PlaceChange` (data only) | **New** `AuditEvent` covers it; not a separate table per workflow |
| CatalogItem / Product / Service | `MenuItem`, `Product` (unused) | **New** `CatalogItem` with `kind`; old tables dropped |
| Offer | — | **New** |
| Media | URLs on `Place` (`coverImage`, `images`) | Keep for public images; **new** `MediaObject` only for private files |
| AuditLog | `PlaceChange` | **Extend**: keep `PlaceChange` for field diffs, add `AuditEvent` for actions |
| Rider, DeliveryTask, DeliveryAssignment, DeliveryStatusHistory, DeliveryProof | — | **New**, FUTURE |

### Constraints and indexes (PROPOSED)

- `BusinessMembership`: unique `(businessId, userId)`. A partial unique
  index allows only **one** `ACTIVE` Owner per business.
- `ClaimRequest`: one open claim per `(businessId, claimantId)` (partial
  unique on open states); index `(status, createdAt)` for the queue.
- `CatalogItem`: index `(businessId, active, section)`; prices are
  integer piastres.
- `Order`: unique `idempotencyKey`; index `(placeId, status, createdAt)`
  and `(customerId, createdAt)`.
- `DeliveryTask`: unique `orderId`; `DeliveryAssignment` has a partial
  unique on one active assignment per task.
- `RiderLocation`: index `(riderId, at)`, with a retention job deleting
  rows older than 30 days.
- Foreign keys everywhere, with `Restrict` on business-owned data. A
  business is archived, never deleted. History tables cascade only with
  their parent.

### Geography

Areas stay centre + radius without PostGIS (ADR-032). Distances use the
**EXISTING** haversine helper (`haversineKm` in
`apps/api/src/modules/places/geo.ts`). Dispatch's "nearest available
rider" uses the same approach at first, over the few riders online in an
area. PostGIS is reconsidered only if
measured query times demand it (**UNKNOWN**).

### Soft deletion and history

Businesses, branches and memberships are never hard-deleted; they move to
`ARCHIVED`/`REMOVED` states. Orders and delivery records are immutable
after completion, apart from admin corrections, which are audited.

## Audit

- **EXISTING:** `PlaceChange` (`apps/api/prisma/schema/change.prisma`)
  logs field-level diffs of place data with actor and source, and supports
  revert and a review queue (M1.4).
- **PROPOSED:** `AuditEvent { id, at, actorId, actorDomain (platform |
  business | rider | customer | system), action, entityType, entityId,
  before?, after?, reason?, requestId }` for:
  - status transitions;
  - membership and role changes;
  - claim decisions and evidence views;
  - admin actions;
  - dispatch overrides.
- Audit rows are append-only: no update or delete route. Reading them
  requires `audit.read`.
- Price and catalog changes reuse the `PlaceChange` pattern: field diffs
  with revert.

## 4. Integration contracts

- **Within the monolith:** modules expose services (TypeScript
  interfaces). They never query another module's tables directly; Prisma
  relations across modules are read only through the owning module's
  service.
- **Events (PROPOSED):** an in-process event bus
  (`@nestjs/event-emitter`, a new dependency, not installed today). Events are written to an outbox table in the same
  transaction as the change, then dispatched. Events:
  - `OrderAccepted`;
  - `OrderReadyForDelivery`;
  - `DeliveryStatusChanged`;
  - `MembershipChanged`;
  - `ClaimDecided`;
  - `BusinessStatusChanged`.

  Consumers are idempotent by event id. This keeps ordering and delivery
  decoupled, and lets a module become a service later if ever needed
  (ADR-044).
- **To clients:** versioned DTOs in `@hawaleak/types` (zod), additive
  changes only (ADR-034). New endpoints are grouped by audience:
  - `/businesses/:id/...` (business apps);
  - `/me/...` (customer);
  - `/rider/...` (delivery);
  - `/admin/...` for new admin-only routes. Existing admin routes stay
    where they are.

## 5. Transactions and concurrency

| Operation | Rule |
| :--- | :--- |
| Claim approval | One transaction: claim status, membership creation, audit, outbox event |
| Role change / Owner removal | Optimistic version on the membership; "last Owner" check inside the transaction |
| Ownership transfer completion | Transaction over both memberships + audit |
| Order placement | Idempotency key; item prices copied at order time; one transaction for order + items |
| Dispatch accept | Conditional update (`WHERE status = OFFERED AND expiresAt > now`), so two riders can't both win |
| Delivery events | Applied only if the transition is valid from the current state; duplicates by `clientEventId` are no-ops |
| Revert (EXISTING, M1.4) | Refused with 409 if the field changed again since |

## 6. Migration considerations

All changes are additive first (ADR-034):

1. **Businesses.** Add `Business` and `Place.businessId` (nullable). A
   backfill creates one business per place. `NOT NULL` is set only after
   every place has a business. *Done in P1.3; `NOT NULL` is P1.7.*
2. **Owners.** Migrate `PlaceOwner` → `BusinessMembership`. The old owner
   endpoints keep working on top of memberships until the minimum app
   version passes the Business app's launch. *Done in P1.4; `PlaceOwner`
   is frozen and dropped in P1.7.*
3. **Roles.** Map `UserRole` to platform roles. The column stays until no
   code reads it.
4. **Catalog.** New tables; `MenuItem`/`Product` are dropped in a
   separate PR (destructive steps get their own PR, per the roadmap's
   cross-cutting rules).
5. **Deploy order.** Every migration ships before the code that needs it.
   `prisma migrate deploy` runs per release (`deploy/vps/RUNBOOK.md`).
