# Multi-product ecosystem roadmap

Status: **architecture track, written 2026-12-10. Not started.** This
roadmap is separate from the approved one in
[`docs/implementation/roadmap.md`](../implementation/roadmap.md), which
isn't changed by it. Order decided in [ADR-035](../decisions/ADR-035.md):

- **M1 finishes first.**
- Then this track runs.
- M2–M6 wait and are re-planned around it before they start.

Each phase gets a detailed plan, reviewed by the founder, just before it
starts, as the M-milestones do. One builder with AI help (ADR-002, kept):
phases run in sequence.

Architecture: [ecosystem overview](../product/ecosystem-overview.md) ·
[identity and access](../architecture/identity-access.md) ·
[business platform](../architecture/business-platform.md) ·
[business lifecycle](../architecture/business-lifecycle.md) ·
[delivery platform](../architecture/delivery-platform.md) ·
[mobile ecosystem](../architecture/mobile-ecosystem.md) ·
[web platform](../architecture/web-platform.md) ·
[backend domain architecture](../architecture/backend-domain-architecture.md) ·
[security and governance](../architecture/security-and-governance.md)

## Order and dependencies

```mermaid
flowchart LR
  P0[P0 Discovery ✓] --> D[Decisions ✓<br/>ADR-035–043]
  D --> M1[Finish M1<br/>existing plan]
  M1 --> P1[P1 Identity,<br/>sessions, memberships]
  P1 --> P2[P2 Lifecycle,<br/>claims, verification]
  P1 --> P3[P3 Capabilities<br/>+ catalog]
  P2 --> P4[P4 Business app]
  P3 --> P4
  P3 --> P5[P5 Business<br/>Dashboard]
  P4 --> P6[P6 Ordering]
  P6 --> P7[P7 Delivery domain<br/>+ dispatch]
  P7 --> P8[P8 Rider app]
  P6 --> P9[P9 Analytics<br/>+ operations]
```

How this compares with the order suggested in the brief:

- **"Business backend APIs" is folded into P1–P3.** Each of those phases
  ships its own API and data model, so a separate backend phase would
  only delay testing them.
- **Ordering (P6) is its own phase before delivery.** Delivery needs
  orders (ADR-042), and none exist today.
- **The Business Dashboard (P5) comes after the catalog**, which is
  ADR-037's "built later". It can move after P6 if the founder prefers the
  app first.

## Cross-cutting rules (every phase)

- **Additive API and schema changes only** (ADR-034). Installed Consumer
  apps keep working. Destructive migrations get their own PR.
- **Security-relevant changes** update `docs/ai/security-policy.md` in the
  same PR. Tenant-isolation tests for every new business, branch or rider
  endpoint.
- **Strings:** every user-visible string is in Arabic and English.
- **Verify empirically:** curl the API, run a browser or device check.
  Tests alone aren't enough (`docs/ai/context.md` rule 5).
- **Shipping:** `dev` → `main` PR, then `prisma migrate deploy` on the
  server, then OTA or store build as needed.

## P0: Discovery and gap analysis ✓

Done 2026-12-10: a read-only review of the repository, with the findings
and decisions recorded in ADR-035–047 and these documents.

## P1: Identity, sessions and memberships

- **Objective:** one identity with separate authorization domains, real
  session control, and businesses with memberships.
- **Prerequisites:** M1 finished and deployed. ADR-044/045 approved
  (2026-12-10).
- **Detailed plan:** [`p1-identity-memberships.md`](./p1-identity-memberships.md).
- **Scope:**
  - Refresh tokens with rotation and revocation, per-app audiences, and
    MFA for platform roles.
  - Sign-in stays phone/email + password. Phone OTP waits for a provider
    (decided 2026-12-10), so it comes in P6. P2.8 sign-up for claims has
    no code step for that reason (founder decision, 2026-12-10).
  - Customer accounts are built with ordering in P6 (decided 2026-12-10).
  - The `Business` table; `Place.businessId`, backfilled with one
    business per place (built, P1.3; `NOT NULL` in P1.7).
  - `BusinessMembership` with roles and branch limits; `PlaceOwner`
    migrated (built, P1.4; `PlaceOwner` is frozen and dropped in P1.7).
  - Platform roles and permissions (ADMIN, REVIEWER, Verification
    Officer).
  - Generic audit events.
- **Deliverables:** migrations, the `identity`, `memberships`,
  `businesses` and `platform-access` modules, updated owner endpoints
  running on memberships, and the per-app version gate.
- **Acceptance:**
  - Every existing owner can still edit their place from today's app.
  - A removed member's next call fails.
  - An Owner token gets nothing from admin routes.
  - Every place belongs to a business.
- **Tests:** the tenant-isolation, revocation and domain-separation suites
  ([identity and access §7](../architecture/identity-access.md#7-tests-the-implementation-must-have)),
  plus the migration tested on a copy of production data.
- **Risks:** breaking installed apps; a migration error that drops an
  owner's access.
- **Rollback:** the old JWT and owner endpoints stay working during the
  compatibility window. `PlaceOwner` rows are kept (frozen since P1.4)
  until memberships are verified; P1.7 drops them. Migrations are additive, so a code rollback doesn't need a
  schema rollback.

## P2: Business lifecycle, claims and verification

Detailed plan: [P2 lifecycle and claims](./p2-lifecycle-claims.md) (approved 2026-12-10).

- **Objective:** businesses can be created by owners or admins and
  claimed online, under separate state machines.
- **Prerequisites:** P1.
- **Status:** built (P2.1–P2.9, 2026-12). The state of the code is in
  [business lifecycle](../architecture/business-lifecycle.md), with its
  [deviations from the proposal](../architecture/business-lifecycle.md#8-deviations-from-the-proposal).
  Online claims are off until `ONLINE_CLAIMS=on` (runbook section 12).
- **Scope:**
  - Lifecycle, verification, publication and branch states (built, P2.1–P2.2).
  - Owner-created drafts with duplicate checks (built, P2.6).
  - Online claims with a shop photo and a phone check (built, P2.5, P2.7;
    the location is shown to the officer, not enforced; the phone check
    is the officer's call).
  - Card claims recorded as claim requests (built, P2.3).
  - Review queue in the super admin (built, P2.7).
  - Ownership transfer workflow (built, P2.9; owners don't start it in the
    app yet).
  - Private evidence storage and retention jobs (built, P2.4; the
    scheduler, ADR-028).
  - Still open: notifications, draft merge, re-verification (open
    question 9), a map picker, a plain `USER` redeeming a card.
- **Acceptance:**
  - An owner with no card creates a business; it's reviewed and
    published in a `LIVE` area.
  - A claim on an owned business never changes its Owner.
  - Rejected claims keep their history.
- **Tests:** every state transition (valid and invalid), concurrent
  approvals, evidence access rules, retention deletion.
- **Risks:** duplicate businesses; fake claims; officer workload.
- **Rollback:** online claims can be switched off by a feature flag;
  cards keep working.

## P3: Capabilities and catalog

- **Objective:** a business's features follow its category, and
  businesses manage products and services with prices.
- **Prerequisites:** P1.
- **Scope:**
  - Capability registry and per-category templates (`supportsDoctors`
    becomes the `doctors` capability).
  - Catalog items, variants, add-ons and offers.
  - Price changes in the change log.
  - Public catalog in discovery responses.
  - Unused `MenuItem`/`Product` tables dropped in a separate PR.
- **Acceptance:** a restaurant has a menu with prices shown in the
  Consumer app; a clinic doesn't see catalog features; no medicine is
  listed for sale.
- **Tests:** capability dependency rules, price validation (integer
  piastres), permission checks per role.
- **Risks:** stale prices; capability drift between API and apps.
- **Rollback:** capabilities can be switched off per category; the
  catalog is additive.

## P4: Business app

- **Basic operations:** [P4.1](./p4-1-business-app-basics.md): owner mode +
  team in the Business app, plus a `business` token audience (proposed
  2026-12-12). **Status:** P4.1.1 to P4.1.5 built and merged on `dev`;
  release config ready. Pending the founder: icons, TestFlight build.
- **Scaffold first:** [P4.0](./p4-0-app-scaffolds.md) builds inert shells
  of this app and the rider app, plus `api-client` and `auth-core`
  (proposed 2026-12-11).
- **Objective:** Hawaleak Business as its own Expo app (ADR-036).
- **Prerequisites:** P1–P3; the store names and bundle ids decided
  (**UNKNOWN**).
- **Scope:**
  - `apps/mobile-business`, plus the `api-client` and `auth-core`
    packages.
  - Business switcher, profile, branches, hours and override, photos,
    catalog, offers, team and invitations.
  - Owner mode moved from the Consumer app with a migration banner.
  - EAS project, update channels, store listings.
- **Acceptance:** an owner manages two businesses and a branch-limited
  manager from the app. Releasing the Business app doesn't touch the
  Consumer app.
- **Tests:** Jest for stores and hooks; device checks on iOS and Android
  in Arabic and English.
- **Risks:** store review time; owners not moving from owner mode.
- **Rollback:** owner mode stays in the Consumer app until the move is
  done.

## P5: Business Dashboard (web)

- **Objective:** the web workspace for businesses (ADR-037).
- **Prerequisites:** P1, P3. The placeholder dashboard was removed in M1.6.
- **Scope:** a new Next.js app with audience `dashboard`. Sections:
  profile, branches, catalog bulk editing, offers, team, insights. Plus
  Docker service, domain and Sentry project.
- **Acceptance:** the same permissions as the Business app, proven by API
  tests. There is no route to admin endpoints.
- **Risks:** maintaining a second business surface.
- **Rollback:** a separate deployment that can be stopped without
  affecting other apps.

## P6: Ordering

- **Objective:** customers order from businesses in the Consumer app; cash
  on delivery (ADR-042).
- **Prerequisites:** P3 (catalog), P4 (businesses accept orders), and the
  open ordering questions answered (zones, fees, cancellations).
- **Scope:**
  - Customer sign-in at checkout, addresses.
  - Orders with idempotency, the order status machine, and the business
    order inbox (app + dashboard).
  - Push notifications (ADR-029). If roadmap M5 hasn't shipped push,
    this phase needs its own native build.
  - At this stage the business delivers or the customer picks up; riders
    come in P7.
- **Acceptance:** a real order placed, accepted and completed in Faqous
  with cash; no medicine orderable.
- **Tests:** idempotency, price snapshot, status transitions, permission
  isolation of orders.
- **Risks:** cash disputes; businesses ignoring orders.
- **Rollback:** ordering switched off per category, area or business.

## P7: Delivery domain and dispatch

- **Foundations first:** [P7.0](./p7-0-rider-foundations.md): rider
  accounts, availability and admin-created test tasks, built before P6 by
  the founder's decision (proposed 2026-12-12). **Status:** P7.0.1 to
  P7.0.5 built and merged on `dev`; `RIDERS` is on in staging config, off
  in production. Pending the founder: icons, TestFlight build, turning
  the flag on in production.
- **Objective:** delivery tasks, rider profiles, dispatch and proof
  ([delivery platform](../architecture/delivery-platform.md)).
- **Prerequisites:** P6; rider employment and pay decided (**UNKNOWN**).
- **Scope:**
  - Rider profiles and verification.
  - Tasks created from accepted orders (via the outbox event).
  - Dispatch offers and assignment.
  - The status machine with offline-safe events.
  - Proof of delivery, location retention.
  - Admin delivery ops view.
- **Acceptance:** the minimum rider contracts exist and are covered by
  tests; a simulated rider completes a task through the API.
- **Risks:** dispatch fairness; location privacy.
- **Rollback:** delivery off per area; orders fall back to pickup or
  business delivery.

## P8: Rider app

- **Scaffold:** the empty shell comes from [P4.0](./p4-0-app-scaffolds.md).
- **Objective:** Hawaleak Delivery for riders.
- **Status:** the foundation (sign-in, availability, active task, offline
  queue, history, account) is built in P7.0.5. Offers, proof and store
  listings are still to do.
- **Prerequisites:** P7.
- **Scope:** `apps/mobile-delivery`:
  - sign-in, availability, offers, active task, navigation hand-off to
    maps;
  - status events with an offline queue;
  - proof, history;
  - its own store listings.
- **Acceptance:** riders deliver real orders in one area for two weeks
  without manual fixes in the database.
- **Risks:** device and permission problems in the field; battery drain.
- **Rollback:** dispatch can assign manually from the admin.

## P9: Business analytics and operations

- **Objective:** insights for businesses: views, calls, orders, popular
  items. This grows from the planned owner stats (ADR-007).
- **Prerequisites:** P6; usage analytics events (roadmap M3, ADR-018)
  re-planned around this track.
- **Scope:** aggregate insights only. Never who viewed what (ADR-007).
- **Risks:** misleading numbers. The rule "never show invented data"
  applies.

## Open questions

| # | Question | Blocks |
| :--- | :--- | :--- |
| 1 | Rider employment model (employees or freelancers) and pay | P7 |
| 2 | Delivery zones and fees; who pays the rider | P6, P7 |
| 3 | Cancellations and refused cash orders | P6 |
| 4 | When to add online payment, and which provider | After P6 |
| 5 | Customer data retention (orders, addresses) | P6 |
| 6 | SMS/WhatsApp OTP provider | P1 |
| 7 | Store names and bundle ids for Business and Delivery | P4, P8 |
| 8 | Business Dashboard path and domain | P5 |
| 9 | Re-verification interval for verified businesses | P2 |
| 10 | When to revisit one builder (ADR-002) | Any phase |
| 11 | Legal review before medicine availability (ADR-040) | Availability (FUTURE) |
| 12 | How M2–M6 are re-planned around this track | After M1 |

## Found during discovery (for the existing plan)

These are on the M1 track, not this one; listed so they aren't lost:

- The M1.4 admin pages (PR #49) were merged into the feature branch
  `feat/m1-4-change-log`, not `dev`.
- The uptime runbook note (commit `d04667c`) was pushed after #50 was
  merged, so it isn't in `dev`.
- `docs/implementation/m0-finish-pilot.md` still says "not started"
  although co-owners are built.
- `docs/ai/context.md` still lists the owner dashboard and the Faqous
  3-month plan as current.
