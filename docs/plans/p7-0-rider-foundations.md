# P7.0: Hawaleak Delivery, rider foundations (detailed plan)

Status: **approved 2026-12-12** by the founder, with the defaults as written. Each
numbered part is its own PR into `dev`.

Progress (2026-12-12): P7.0.1 to P7.0.5 are merged on `dev`. P7.0.6 has its
repo part done; the founder steps are pending (see P7.0.6).

Roadmap entries: [P7 Delivery domain](./mobile-ecosystem-roadmap.md#p7-delivery-domain-and-dispatch)
and [P8 Rider app](./mobile-ecosystem-roadmap.md#p8-rider-app). The app
shell is from [P4.0](./p4-0-app-scaffolds.md).

Design: [delivery platform](../architecture/delivery-platform.md) (status
machine §4, API contracts §5, offline rules §6, location §7).

Decisions it builds on:

- [ADR-042](../decisions/ADR-042.md): Hawaleak riders deliver; cash on
  delivery first; no medicines.
- [ADR-044](../decisions/ADR-044.md): one API; Delivery is a module that
  never reads other modules' tables.
- [ADR-045](../decisions/ADR-045.md): a `delivery` audience; removing a
  rider takes effect quickly.
- [ADR-047](../decisions/ADR-047.md): `apps/mobile-delivery` is its own
  app.

## Why "foundations", and the order exception

Real deliveries need orders (P6) and answers that don't exist yet:
- rider employment and pay;
- zones and fees;
- cash settlement;
- cancellations and refused orders;
- customer data retention;
- an OTP provider.

The founder approved (2026-12-12) building the parts that need **none** of
these, now:
- vetted rider accounts;
- availability;
- the delivery task status machine, run end to end with tasks an admin
  creates by hand.

That puts part of P7 before P6. Nothing here reads orders, so P6 later only
adds "a task created from an accepted order" (roadmap P7) next to "a task
created by an admin".

## Decisions (founder, 2026-12-12)

| # | Question | Decision |
| :--- | :--- | :--- |
| D1 | Scope | Rider foundations only: accounts, profile, availability, admin-created tasks, status flow |
| D2 | Timing | Build now, during the beta; additive API only |

Defaults the plan takes unless the founder changes them:

- **Rider sign-in is phone + password, created by an admin.** No OTP is
  needed (the provider is UNKNOWN). Riders are vetted people, like staff.
  The first sign-in must change the password.
- **Everything rider-facing is behind a `RIDERS` flag** (404 while off),
  like `ONLINE_CLAIMS`. Production stays off until the founder turns it on.
- **No real customer data.** A test task holds a drop-off **label and map
  point** (e.g. "Test: Faqous station"), with no recipient name or phone,
  until retention (roadmap Q5) is decided. The admin form says so.
- **Maps hand-off, no tracking.** The app opens Apple or Google Maps for
  directions. There is no location permission and no live location; that
  waits for §7's retention rules.

## Parts

### P7.0.1 API: data model (additive migration) (done, #119)

Tables:
- **`RiderProfile`:** `userId` (unique), `displayName`, `status`
  (`PENDING`, `ACTIVE`, `SUSPENDED`), `available` (bool),
  `availableChangedAt`, `createdById`, timestamps.
- **`DeliveryTask`:**
  - `source` (`ADMIN` now; `ORDER` in P6);
  - `pickupPlaceId`;
  - `dropoffLabel` and `dropoffLat`/`dropoffLng`;
  - `status`, from delivery-platform §4: CREATED, SEARCHING_RIDER,
    ASSIGNED, UNASSIGNABLE, AT_PICKUP, PICKED_UP, AT_DROPOFF, DELIVERED,
    FAILED, RETURNED, CANCELLED;
  - `riderId`, `createdById`, `failReason`, `version`, timestamps.
- **`DeliveryStatusHistory`:** `taskId`, `from`, `to`, `actorId`,
  `actorKind` (`RIDER`/`ADMIN`), `clientEventId` (unique per task), `at`
  (server time), `deviceAt`, `note`.

Rules:
- **No new `UserRole`.** Being a rider means an `ACTIVE` `RiderProfile`,
  checked on every call (identity-access §6).
- **One migration,** additive only. It follows release-policy, and the dev
  Neon branch is used first.

### P7.0.2 API: rider auth and the `delivery` audience (done, #121)

- **Sign-in:**
  - `POST /rider/auth/login` (phone + password) works only with an
    `ACTIVE` profile.
  - Session kind `rider`, `aud: delivery`, with refresh.
  - `POST /rider/auth/password` is required while `mustChangePassword` is
    set.
- **Suspension:** suspending a rider ends their sessions. The profile check
  on every call blocks any token still alive.
- **Audience:** a `delivery` token reaches only `/rider/*`. `app` and
  `business` tokens get 401 there.
- **Tests:**
  - Each audience on each route (`route-access.spec.ts`).
  - Suspended mid-session gets 401 on the next call.
  - The flag off gives a 404 everywhere.

### P7.0.3 API: rider routes (done, #124)

Per delivery-platform §5, the subset with no orders and no dispatch:
- **Profile:** `GET /rider/me`, and `PUT /rider/me/availability`.
- **Tasks:** `GET /rider/tasks/active` (at most one in P7.0), `GET
  /rider/tasks/:id` (only your own; otherwise 404), and `GET
  /rider/history` (paginated).
- **Status events:** `POST /rider/tasks/:id/events` with `{ type,
  clientEventId, deviceAt }`.
  - Only the assigned rider, and only along §4's arrows (AT_PICKUP,
    PICKED_UP, AT_DROPOFF, DELIVERED, FAILED + reason).
  - A duplicate `clientEventId` returns the first result.
  - An invalid or stale event is stored as flagged and gets 409, so it is
    never applied.
- **Shared types:** DTOs in `@hawaleak/types`, versioned.

### P7.0.4 Admin: riders and test tasks (`apps/web/admin`) (done, #127)

- **Riders page:**
  - Create a rider: phone, name, a one-time password shown once.
  - Activate, suspend or reset password; each action writes an
    `AuditEvent`.
- **Delivery tasks page:**
  - Create a test task: pickup = a place, drop-off = a label + point on
    the map.
  - Assign it to an available rider. Assignment is manual; there are no
    offers or timeouts.
  - Cancel, with a reason. After PICKED_UP, a reason is required
    (delivery-platform §4).
  - Mark RETURNED.
- **Task view:** a list with filters, and each task's full status history.
- **Access:** ADMIN only with an `aud: admin` token (`riders.manage`,
  `delivery.manage`). These are added to `ADMIN_AUDIENCE_ONLY`.
- **i18n:** every string in both `en.json` and `ar.json`.

### P7.0.5 Rider app (`apps/mobile-delivery`) (done, #125)

- **Sign-in:** the real form, with a first-sign-in password change and
  "تواصل مع الإدارة" (contact the admin) for help. Drop the dev switch.
- **Home:**
  - An availability toggle that works.
  - The active task card: pickup place, drop-off label, and the next
    action button (وصلت للمحل / استلمت الطلب / وصلت للعميل / تم التسليم),
    plus "مشكلة؟" for FAILED with a reason.
  - "افتح الخريطة" opens directions in Apple or Google Maps.
- **Offline queue:** status events wait in a persisted queue with
  `clientEventId`. They retry in order when the phone is online again, and
  the UI shows "هيتبعت لما النت يرجع" (sends when the internet is back).
  The server decides, and a 409 shows the server's state.
- **History:** past tasks.
- **Account:** sign out, version footer.
- **No permissions added:** no location, camera or notifications.
- **Tests:**
  - Queue ordering, duplicate and offline behaviour.
  - The button for each state.
  - The availability toggle.
  - Sign-in errors.

### P7.0.6 Release (internal TestFlight) (repo part done, founder steps pending)

Done in the repo (2026-12-12):
- `render.yaml`: staging has `RIDERS=on`. Dev turns it on in `.env`.
- Production defaults to off: `ridersEnabled()` is true only for `on`, so
  unset, `off` or a typo keep every `/rider/*` route at 404. Production
  config (`docker-compose.yaml`, `deploy/`) is unchanged.
- `apps/mobile-delivery/eas.json`: `preview` and `production` set
  `EXPO_PUBLIC_API_URL` to `https://api.hawaleak.com`.
- `eas-build-post-install` builds every workspace package the app imports
  (`types`, `tokens`, `auth-core`, `api-client`).
- CLAUDE.md / AGENTS.md have the Delivery app commands and the flag.
- The roadmap has the P7/P8 status notes.

Pending, founder actions:
- Real icon and splash for the Delivery app.
- EAS build pointed at staging (flag on), then internal TestFlight. Note
  the `preview` and `production` profiles point at production, where the
  flag is off, so use an env override for a staging build.
- Run the acceptance steps below on staging.
- Turn `RIDERS` on in production, and create real rider accounts there,
  only when the founder decides.

Open items for the founder:
- **Support WhatsApp number:** the rider "تواصل مع الإدارة" (contact
  admin) shows no number. Give one and it goes in the app.
- **Rider phone and password also work on `/auth/owner/login`.** That
  gives only a plain USER app token, with no rider or owner access. Decide
  whether to block it or leave it.
- **"مشكلة؟" (problem) / FAILED is offered only at AT_DROPOFF**, as
  delivery-platform §4 allows. Decide whether riders need it earlier.

## Acceptance

On staging (flag on), an end-to-end run:
1. The admin creates a rider, then a test task, and assigns it.
2. The rider signs in on the TestFlight build, changes the password and
   goes available.
3. The rider moves the task to DELIVERED with the phone offline for one
   step. The queued event syncs when back online.
4. The admin sees the full history.

Plus these checks:
- A second rider gets 404 on that task.
- A suspended rider is out on their next request.
- Production with the flag off answers 404 on every `/rider/*` route.
- The consumer and business apps are unaffected.

## Not in P7.0

- Orders, customers, addresses.
- Dispatch offers and timeouts, the UNASSIGNABLE automation.
- Proof code or photo.
- Live location.
- Push notifications.
- Earnings, cash settlement.
- OTP sign-in.
- Rider documents and verification uploads.
- Android/Play release.

## Open decisions (still blocking P6 / the rest of P7)

| # | Question | Blocks |
| :--- | :--- | :--- |
| Q1 | Rider employment model and pay | Real riders, earnings |
| Q2 | Delivery zones and fees; who pays the rider | P6, dispatch |
| Q3 | Cancellations and refused cash orders | P6 |
| Q5 | Customer data retention (orders, addresses) | Real drop-off data, P6 |
| Q6 | OTP provider | Rider (and customer) phone sign-in with a code |
| — | Proof-of-delivery photo retention, location retention | Proof, tracking |

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Schema change on production Neon during the beta | Additive migration, run on the dev branch first; release-policy checklist |
| Rider routes reachable before they're ready | `RIDERS` flag, 404 while off; audience checks |
| Test tasks mistaken for real data | `source: ADMIN`, "تجربة" (test) label, no customer fields |
| Building without the employment/pay answers creates rework | Only parts that don't depend on them; the open decisions are listed above |

## Rollback

- **API:** flag off. Riders are 404 immediately and sessions are useless.
  The tables stay, which is harmless and additive.
- **Admin:** the pages hide behind the same flag.
- **App:** it's internal TestFlight, so stopping testing is enough.
