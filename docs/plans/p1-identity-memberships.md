# P1: Identity, sessions and memberships (detailed plan)

Status: **approved 2026-12-10; in progress** (P1.1–P1.7 built). It starts after M1
is finished and deployed ([ADR-035](../decisions/ADR-035.md)), and needs
the founder's go-ahead on this plan. Each numbered part below is its own
PR into `dev`.

Decisions it builds on:

- [ADR-038](../decisions/ADR-038.md): businesses, ownership vs roles.
- [ADR-041](../decisions/ADR-041.md): permission-based platform roles.
- [ADR-044](../decisions/ADR-044.md): modular monolith.
- [ADR-045](../decisions/ADR-045.md): sessions.
- [ADR-034](../decisions/ADR-034.md): additive changes.

Design background: [identity and access](../architecture/identity-access.md),
[backend domain architecture](../architecture/backend-domain-architecture.md).

**Decided 2026-12-10 for this phase:**

- ADR-044–047 are approved.
- Today's co-owners: the one who redeemed a card **first** becomes Owner;
  the others become Business Admins.
- Sign-in stays **phone/email + password**. OTP waits for a provider
  (P2/P6).
- Customer accounts are built with ordering (P6), not here.

## Goal

1. Sessions that can be revoked, with short access tokens and refresh
   tokens, without breaking installed apps.
2. Every place belongs to a **Business**, and owners reach their places
   through **memberships** with roles, not `PlaceOwner` rows.
3. Platform routes are checked by **permission**, and admin-only routes
   accept only admin-audience tokens.

Owners notice nothing: the app's owner mode keeps working, through the
same endpoints.

## Today (what changes)

| Area | Today (EXISTING) | After P1 |
| :--- | :--- | :--- |
| Tokens | One JWT, 7 days, payload `{ sub, role, email?, phone? }` (`auth.module.ts`, `jwt-payload.ts`); no refresh, no revocation | Same JWT shape + `sid` (session) + `aud`; 15-minute tokens with rotating refresh tokens for clients that opt in; every token tied to a revocable session |
| Token check | `JwtStrategy.validate` returns the payload; no DB lookup | Also checks the session isn't revoked (one indexed lookup) |
| Mobile client | `apps/mobile/src/lib/api.ts` signs out on any 401 | Refreshes once on 401, then retries; signs out only if refresh fails |
| Admin client | NextAuth keeps the API token in its session (`apps/web/admin/src/auth.ts`) | Keeps access + refresh tokens and refreshes in the `jwt` callback |
| Ownership | `PlaceOwner` (≤ 3 per place), checked in `OwnerService.assertOwns` | `BusinessMembership` (role, status), checked by a `BusinessAccess` service; `PlaceOwner` frozen, then dropped |
| Claim cards | Redeem → `PlaceOwner` row | Redeem → membership: Owner if the business has none, else Business Admin (still ≤ 3 card-created members) |
| Platform roles | `@Roles(ADMIN, DATA_ENTRY)` on routes | `@Permission('…')`, with a code-defined map from role to permissions |

## Design

### Sessions (P1.1)

```prisma
model Session {
  id          String    @id @default(cuid())
  userId      String
  audience    String    // 'app' | 'admin' (later: business, delivery, dashboard)
  userAgent   String?
  createdAt   DateTime  @default(now())
  lastUsedAt  DateTime  @default(now())
  revokedAt   DateTime?
  revokeReason String?
  refreshTokens RefreshToken[]
  @@index([userId])
}

model RefreshToken {
  id          String    @id @default(cuid())
  sessionId   String
  tokenHash   String    @unique   // sha256 of a 256-bit random token
  createdAt   DateTime  @default(now())
  expiresAt   DateTime            // 30 days
  usedAt      DateTime?           // set when rotated
}
```

**Sign-in.** The existing login and claim routes, unchanged in path and
body:

- They always create a `Session`.
- A client that sends `X-Client-Supports: refresh` (the **EXISTING**
  mechanism in `src/common/client-supports.ts`) receives:
  - `accessToken`: 15 minutes, `aud` set, `sid` set;
  - `refreshToken`.
- Any other client receives today's 7-day `accessToken` (with `sid`, so
  it is revocable too). Installed apps keep working.

**New routes:**

| Route | Behaviour |
| :--- | :--- |
| `POST /auth/refresh` `{ refreshToken }` | Rotates: marks the old token used and returns a new pair in the same session. If a token that was already used is presented again, the whole session is revoked (theft detection). Throttled. |
| `POST /auth/logout` | Revokes the current session. |
| `POST /auth/logout-all` | Revokes all of the user's sessions. |

**Every request:**

- `JwtStrategy` loads the session by `sid` and refuses it if revoked.
- `lastUsedAt` is updated at most once a minute.
- Tokens issued before P1 have no `sid`. They are accepted until they
  expire (at most 7 days after the deploy).

**Audience:**

- Admin web tokens get `aud: 'admin'`; app tokens get `aud: 'app'`.
- Admin-only routes require `aud: 'admin'`. These are: users, category
  and area writes, the change log, owners/members management, and
  `/health/sentry-test`. The mobile app calls none of them; checked in
  `apps/mobile/src` on 2026-12-10.
- Old admin sessions (no `aud`) sign in again once after the deploy.

**Revocation triggers:**

- password change;
- account disabled;
- an admin revoking a user's sessions;
- refresh-token reuse.

Removing a member does **not** revoke sessions: membership is checked on
every business call instead (P1.4).

### Businesses and memberships (P1.3, P1.4)

```prisma
enum BusinessStatus   { DRAFT ACTIVE SUSPENDED ARCHIVED }
enum BusinessRole     { OWNER ADMIN BRANCH_MANAGER EDITOR STAFF VIEWER }
enum MembershipStatus { INVITED ACTIVE SUSPENDED REMOVED }

model Business {
  id                String         @id @default(cuid())
  name              String
  nameAr            String?
  primaryCategoryId String
  status            BusinessStatus @default(ACTIVE)
  places            Place[]
  memberships       BusinessMembership[]
  createdAt         DateTime       @default(now())
  updatedAt         DateTime       @updatedAt
  archivedAt        DateTime?
}

model BusinessMembership {
  id          String           @id @default(cuid())
  businessId  String
  userId      String
  role        BusinessRole
  status      MembershipStatus @default(ACTIVE)
  version     Int              @default(0)   // optimistic concurrency
  source      String           // 'CARD' | 'INVITE' | 'MIGRATION' | 'ADMIN'
  branches    MembershipBranch[]             // empty = all branches
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
  removedAt   DateTime?
  @@unique([businessId, userId])
  @@index([userId])
}

model MembershipBranch {
  membershipId String
  placeId      String
  @@id([membershipId, placeId])
}

model AuditEvent {
  id          String   @id @default(cuid())
  at          DateTime @default(now())
  actorId     String?
  actorDomain String   // platform | business | system
  action      String   // e.g. membership.role_changed, session.revoked
  entityType  String
  entityId    String
  before      Json?
  after       Json?
  reason      String?
  @@index([entityType, entityId, at])
}
```

- `Place.businessId String?` is added. It becomes `NOT NULL` in P1.7,
  after every place has one.
- The migration also adds a partial unique index: one `ACTIVE` `OWNER`
  per business (`WHERE role = 'OWNER' AND status = 'ACTIVE'`).
- `Business.status` is the only lifecycle field P1 adds. Every existing
  business starts `ACTIVE`. Verification and publication states come in
  P2.

**Backfill**, in the same migration, as SQL:

1. One `Business` per `Place`, with the same name, `nameAr` and
   `primaryCategoryId` as the place.
2. Set `Place.businessId`.
3. For each place's `PlaceOwner` rows ordered by `createdAt`: the first
   becomes `OWNER`, the rest become `ADMIN`. All get `status ACTIVE`,
   `source MIGRATION`.
4. One `AuditEvent` per created membership.

**Permissions** (business), a fixed map in code, as in
[identity and access §3](../architecture/identity-access.md#3-business-roles-and-permissions-proposed).
A `BusinessAccess` service gives the answer for (user, business, branch?,
permission):

- active membership + role permission + branch limit → allowed;
- anything else → **404**, as owner mode does today.

`OwnerService.assertOwns(placeId, userId)` becomes "has an active
membership of this place's business, with permission to edit branches,
for this branch". All existing `/owner/places/*` routes keep their paths
and responses.

**Claim cards** (`AuthService.claim`):

- The same transaction and race guards as today.
- Redeeming creates an `OWNER` membership if the business has no active
  Owner, else `ADMIN`.
- The limit stays at 3 card-created members per business.
- "Already a member" gives a 409 without consuming the code, as today.

**Admin owners panel:**

- `GET /places/:id/owners` and `DELETE /places/:id/owners/:userId` keep
  their paths and responses, reading and writing memberships.
- Removing the Owner while Admins remain promotes the oldest Admin to
  Owner, with an audit event. If nobody remains, the business has no
  members.

**New business routes** (business audience: the app for now). They are
used by the Business app in P4; in P1 they are covered by tests and
curl.

| Route | Permission |
| :--- | :--- |
| `GET /me/businesses` | Signed in: the user's active memberships with role and business |
| `GET /businesses/:id` | Any member |
| `PATCH /businesses/:id` (name, nameAr) | Owner, Admin |
| `GET /businesses/:id/members` | Owner, Admin (phones masked except own) |
| `PATCH /businesses/:id/members/:membershipId` (role, branches; with `version`) | Owner, Admin (never to or from Owner) |
| `DELETE /businesses/:id/members/:membershipId` | Owner, Admin (not the Owner); a member may remove themselves |
| `POST /businesses/:id/invites` (role, branches) → one-time invite code | Owner, Admin |
| `POST /auth/invite/accept` `{ code, phone, password }` | Public, throttled, the same flow as card claims |

Invite codes reuse the claim-code mechanics: 8 characters, stored hashed,
valid 7 days, single use. Without OTP, possessing the code is the proof,
as with cards.

**`PlaceOwner`** is frozen from P1.4 on: no reads or writes. It is
dropped in P1.7.

### Platform permissions (P1.5)

- A `@Permission('areas.write')` decorator and a guard. Permissions come
  from a code-defined map:
  - `ADMIN` → all;
  - `DATA_ENTRY` → today's collector rights;
  - `REVIEWER` and Verification Officer are added when M2 and P2 need
    them (ADR-041).
- Every `@Roles` on platform routes is replaced one-for-one, and the
  security-policy matrix is unchanged. Tests prove each route's access is
  the same before and after.
- `UserRole` stays. `PLACE_OWNER` keeps meaning "owner-mode account" for
  old builds.

### Admin two-step login (P1.6)

- TOTP for `ADMIN`. Enrolment is in the admin settings (QR code + 8
  backup codes, stored hashed). Login asks for the code after the
  password. The secret is stored encrypted, with `MFA_KEY` from env.
- **Rollout:** optional at first, then required for `ADMIN` once the
  founder has enrolled.

## Parts and order

| # | PR | Contents | Ships |
| :--- | :--- | :--- | :--- |
| P1.1 | Sessions API | `Session`, `RefreshToken`; `sid`/`aud`; refresh, logout; session check per request; opt-in via `X-Client-Supports: refresh` | API deploy (old clients unaffected) |
| P1.2 | Clients refresh | Mobile `api.ts`: send `refresh` support, store the refresh token in SecureStore, refresh once on 401 then retry; admin NextAuth: refresh in `jwt` callback, `aud: admin` | OTA `JS_BUILD` 4; admin deploy |
| P1.3 | Businesses schema + backfill | Models above, `Place.businessId` nullable, backfill, `AuditEvent` | Migration (additive) |
| P1.4 | Memberships live | `BusinessAccess`; owner routes, claim cards and admin owners panel on memberships; business routes; invites | API deploy |
| P1.5 | Platform permissions + audience | `@Permission` guard; admin-only routes require `aud: admin` | API deploy |
| P1.6 | Admin MFA | TOTP enrolment and login | API + admin deploy |
| P1.7 | Cleanup (destructive, own PR) | `Place.businessId` `NOT NULL`; drop `PlaceOwner` | Migration, after P1.4 has run in production for a week |
| P1.8 | Docs and policy | `docs/ai/security-policy.md` (sessions, memberships, permission matrix), `docs/ai/architecture.md`, data model | — |

Rough size for one builder: 3–4 weeks. It's re-checked before P1.1
starts.

## As built

**P1.1 (2026-12-10):**
- `Session` and `RefreshToken` tables, added by migration
  `20261212120000_sessions` (additive). `SessionsService` lives in the
  `auth` module.
- Sign-in reads `X-Client-Supports: refresh` and `X-Client-App: admin`.
- `POST /auth/refresh`, `/auth/logout` and `/auth/logout-all` are live.
- One step beyond the plan: the per-request session check also uses the
  account's **current** role, so a demotion applies on the next call, not
  when the token expires.
- Sessions from long-token clients are never cleaned up. They're kept
  until the scheduler (ADR-028) can delete those older than their token.

**P1.2 (2026-12-10):**
- Mobile, `JS_BUILD` 4:
  - sends `X-Client-Supports: categories,refresh`;
  - keeps the refresh token in SecureStore;
  - on a 401, refreshes once (one request in flight at a time), then
    retries;
  - "Sign out" calls `/auth/logout`.
- Admin:
  - signs in with `refresh` and `X-Client-App: admin`;
  - refreshes in the NextAuth `jwt` callback, **in the proxy only**;
  - a 401 from the API ends the admin session through
    `/api/session-ended`;
  - sign-out revokes the API session.
- Found while testing the admin against a 90-second token: Next only
  passes cookies set with `NextResponse.cookies` from the proxy to the
  page. A refresh in the proxy therefore didn't reach server components,
  which then refreshed again with the spent token (saved only by the 10 s
  grace) or, after an idle gap, called the API with the expired token.
  Now the proxy re-sets the cookie through `NextResponse`, and server
  components never refresh.
- Admin sessions from before P1.2 have no refresh token and keep working
  until their 7-day token ends.

**P1.3 (2026-12-10):**
- Migration `20261213120000_businesses` (additive). It adds:
  - `Business`, `BusinessMembership`, `MembershipBranch` and `AuditEvent`;
  - the nullable `Place.businessId`;
  - the partial unique index for one active Owner per business.
- Beyond the plan:
  - `Business.primaryCategoryId` is a foreign key to `Category`.
  - `AuditEvent` also has an index on `(actorId, at)`.
- The backfill is safe to run again. It only adds a business for places
  without one, and a membership for `PlaceOwner` rows without one.
  - Run it again in P1.4, to pick up card claims made between the P1.3
    and P1.4 deploys (they still write `PlaceOwner`).
  - Run it again in P1.7, before `NOT NULL`, for places created by seed
    scripts.
- Every place created through the API now also creates its business, with
  the same name and category, in the same transaction.
- `businessId` is left out of public place responses (`PUBLIC_OMIT`).
- Checked on a local copy of the schema with demo places and made-up
  co-owners:
  - places = businesses;
  - `PlaceOwner` rows = memberships = audit events;
  - the earliest co-owner is Owner and the rest are Admins;
  - a second run only added the new co-owner;
  - a second active Owner is refused by the index;
  - `prisma migrate diff` shows no drift.
- On a Neon branch of production (2026-12-10), applied together with the
  P1.1 migration: production has 2 places and no owners yet. Result: 2
  businesses, no unlinked places, names and categories match, the
  Owner index exists. The co-owner rules were checked only on the local
  data above.

**P1.4 (2026-12-10):**
- Migration `20261214120000_business_invites`:
  - adds `BusinessInvite`: code hash, role, `placeIds` (the branch
    limit), creator, expiry, use and revocation;
  - runs the P1.3 backfill again, unchanged apart from its audit reason,
    for card claims and places added between the two deploys.
- `BusinessAccess` (`apps/api/src/modules/business`) with the permission
  map from identity-access §3. Beyond the plan:
  - The Branch Manager's partial member management ("own branch, roles
    below own") waits for P4. In P1 only Owners and Admins manage
    members.
  - Only Branch Managers, Editors and Staff can have a branch limit,
    matching footnote ¹. A limit on any other role gives a 400.
- Owner routes (`/owner/places*`) need "edit branches" on that branch.
  Paths and responses are unchanged.
- Claim cards:
  - They lock the place, then its business. A place without a business
    gets one on the spot.
  - The limit of 3 counts active members with source `CARD` or
    `MIGRATION`, because migrated members came from cards. Removing a
    member frees a place, as before.
  - The error messages are unchanged.
- A `SUSPENDED` member counts as a member (409). A `REMOVED` member who
  comes back by card or invite gets the same row back, with the new role
  and no branch limit (an invite's limit applies), and `version` goes up.
  `@@unique([businessId, userId])` stays.
- The Owner can't leave or be removed by members (409): that needs the
  ownership transfer in P2. Only the admin panel removes an Owner, and it
  promotes the oldest Admin. Admins are promoted, other roles are not.
- When an invite is accepted, branches deleted since it was created are
  dropped. An invite with no branches left is invalid.
- Route responses:
  - `GET /me/businesses` and `GET /businesses/:id/members` return
    `{ items }`;
  - `GET` and `PATCH /businesses/:id` return `{ data }`;
  - `DELETE` returns 204;
  - the member PATCH returns the member list.
  - The types are in `@hawaleak/types` (`business.ts`).
- Rollback (removed in P1.7, along with the table it rebuilt; in git
  history): `apps/api/prisma/rollback/p1-4-resync-place-owners.sql`
  rebuilt `PlaceOwner` from active members who can edit (Owner, Admin,
  Branch Manager, Editor) on the branches they reach. It also deleted the
  rows of members removed since. Tested locally both ways; a second run
  changes nothing.
- Checks:
  - API unit tests: 468 pass. They cover the permission table row by row,
    role × branch limits, last Owner and promotion, version conflicts,
    invites and claims.
  - Local DB: the migration re-run picked up a late co-owner as Admin and
    gave a business to a place without one. `prisma migrate diff` shows
    no drift.
  - curl e2e against the local API: 54 checks pass. They cover claims
    (Owner, then Admin), owner edits through memberships, cross-business
    404s, invites (role and branch rules, reuse, existing member), version
    conflicts, the Owner rules, admin removal with promotion, re-claiming
    after removal, an app token on the admin route (403), and a legacy
    owner login.
  - Neon check branch (2026-12-10): the migration applied; 2 places, 2
    businesses, none unlinked.

**P1.5 (2026-12-10):**
- `@Permission('…')` and `PermissionGuard` replace `@Roles` and
  `RolesGuard` on every route; both old files are gone. The map is in
  `auth/permissions.ts`:
  - staff (`ADMIN`, `DATA_ENTRY`): `places.view_internal`,
    `places.write`, `doctors.write`, `claims.issue`, `uploads.presign`;
  - `ADMIN` only: `places.delete`, `doctors.delete`, `owners.manage`,
    `areas.manage`, `categories.manage`, `users.manage`,
    `changes.review`, `ops.sentry_test`;
  - `PLACE_OWNER`: `owner.places`, `business.access`, `uploads.presign`.
- **Audience:** the `ADMIN`-only permissions also need an `aud: admin`
  token. Staff permissions accept both audiences, because field staff use
  the app (`/places/mine`, create, edit, photos).
- **Choices beyond the plan:**
  - A wrong audience answers **401**, not 403 (RFC 6750
    `invalid_token`). The admin web already sends a 401 to sign-in, so an
    old admin session re-signs in by itself with no admin change. A role
    without the permission still gets 403.
  - The guard fails closed: a route with the guard but no `@Permission`
    is refused.
  - Inline staff checks inside handlers (`isStaff` for COLLECTING areas,
    the ADMIN area override) stay role-based; they aren't route guards.
- **Verification:**
  - `route-access.spec.ts` lists every route with its guards and the
    roles `@Roles` admitted just before the swap. For each route and role
    it checks the new guard with an admin token (same roles) and an app
    token (same, except `ADMIN`-only routes admit nobody). It also fails
    on a route that isn't in the table. A deliberate mutation (giving
    `DATA_ENTRY` a delete) made it fail.
  - API: 541 tests and the typecheck pass.
  - curl e2e against the API on the Neon check branch (Docker was down):
    32 checks pass. They cover admin with admin and app tokens, an admin
    token after refresh, data entry from both apps, owner, and anonymous
    requests.

**P1.6 (2026-12-10):**
- `MfaFactor` (sealed secret, `enabledAt`, `lastStep`, failure count and
  lock) and `MfaBackupCode` (sha256), plus `Session.mfaAt`. Added by
  migration `20261215120000_admin_mfa` (additive). TOTP, base32 and the
  AES-256-GCM box are hand-written on `node:crypto` (RFC 6238 test
  vectors in the spec), so the API gets no new dependency. The admin
  adds `qrcode` to draw the QR code on the server.
- **Admin-app sign-in only.** A correct password on the admin app gets a
  5-minute challenge instead of tokens. The code step opens a session
  marked as checked, and its tokens carry `amr: ['pwd','otp']`. The
  mobile app is never asked: since P1.5 its tokens can't reach
  admin-only permissions, so an `ADMIN` there has field-staff rights.
  Asking there would need a mobile release; it's left for when an admin
  role exists in the app.
- **Rollout switch:** `MFA_REQUIRED=on` makes admin-only permissions
  also need `amr` with `otp`, so password-only admin sessions get a 401
  and sign in again. An `ADMIN` without two-step sign-in sets it up
  during sign-in (QR, first code, backup codes, then the next code).
  Turning it off is refused while it is required. Default `off`.
- **Choices beyond the plan:**
  - Turning it on ends the account's other sessions: they were opened
    with the password alone.
  - 5 wrong codes lock code entry for 15 minutes (429), on top of the
    5/min per-IP throttle.
  - Each code works once (replay check on the time step).
  - The challenge token is signed with a key derived from `JWT_SECRET`
    but different from it: the JWT strategy still accepts tokens without
    `sid`, so a challenge signed with the same secret would have passed
    as an access token.
  - A wrong code in settings is a 400, not a 401, because the admin's
    `apiFetch` signs the user out on any 401.
- **Lockout:** `pnpm --filter @hawaleak/api mfa:reset <email> --reason
  "…"` removes the factor, ends the sessions and writes an `mfa.reset`
  audit event (runbook §10).
- **Verification:**
  - API: 597 tests and the typecheck pass. `route-access.spec.ts` gains a
    table of routes added since P1.5 and the required-mode guard cases.
  - Admin: typecheck and `next build` pass.
  - Live run against the API on the Neon check branch (Docker was down),
    with a throwaway `MFA_KEY`: 37 checks pass.
    - **Optional mode:** setup and enable; other sessions ended; challenge
      at sign-in; the mobile app is not asked; a wrong code; replay; a
      backup code used once; refresh keeps `amr`; new backup codes.
    - **Required mode:** a password-only token refused; turning it off
      refused; enrolment during sign-in for a new admin.
    - **Reset command:** sessions ended; sign-in asks to enrol again.
  - Not yet clicked through in a browser: the admin login code step and
    the Settings card.

**P1.7 (2026-12-10, built; not to be deployed before its gates):**
- Migration `20261216120000_drop_place_owner`, in one explicit
  transaction:
  1. re-runs the P1.3 backfill (a business for each place without one; a
     membership for each `PlaceOwner` row with no membership of any
     status, with an audit event);
  2. `Place.businessId` becomes `NOT NULL`;
  3. `PlaceOwner` is dropped.
- **Backfill fix beyond the plan.** The re-run ranks owners differently
  from P1.3, which assumed one place per business:
  - it ranks only owners who still lack a membership, so a removed
    earliest owner can't take the Owner slot;
  - it ranks per business, so a business with several branches gets at
    most one Owner;
  - it keeps one row per (business, user), for an owner of several
    branches.

  The first test run showed the first problem: the business was left
  with no active Owner.
- Code: `lockPlaceBusiness` no longer creates a business on the spot,
  and the "place without a business" branches are gone (3 tests of that
  case removed). `seed-demo.mjs` creates a business for each new demo
  place; `--remove` deletes the businesses it leaves empty. The P1.4
  rollback script is removed: after P1.7 there is no `PlaceOwner` to
  rebuild.
- **Deploy:** runbook §10, "P1.7 cleanup deploy". Migrations run at
  deploy, so the Neon restore point is taken before the merge is
  deployed.
- **Verification:**
  - API: 594 tests and the typecheck pass.
  - `prisma migrate deploy` ran on two throwaway Neon branches of the
    check branch, seeded with these edge cases:
    - a place without a business;
    - an earliest owner since removed;
    - an unmigrated owner of two branches;
    - a later unmigrated owner.

    All came out as expected:
    - the table is gone and the column is `NOT NULL`;
    - the earliest missing owner became Owner, once;
    - the later owner became Admin;
    - the removed member stayed removed;
    - 2 audit events.
  - `seed:demo` twice, then `--remove`: 30 places and 30 businesses
    created, none duplicated, all removed.
  - The API on the migrated branch: public place routes, the admin
    owners list and removal, and a claim card on the backfilled place
    all work.

## Acceptance

- Installed app builds (JS build ≤ 3) keep signing in and editing as
  owners with no update.
- With JS build 4: an owner stays signed in for days through refresh. A
  revoked session (admin action or logout-all) fails on the next call.
  Reusing a refresh token revokes the session.
- Every place has a `businessId`; every former `PlaceOwner` has an active
  membership. The earliest co-owner is Owner, and the others are Business
  Admins.
- A member of business A gets 404 from every business-B route (list
  filters and IDs in bodies included). A branch-limited member can't edit
  another branch.
- An app-audience token gets 401/403 on admin-only routes; the admin
  works after one re-login.
- Platform route access is identical before and after the permission
  guard (a test table over every route).
- `ADMIN` can enrol in and use two-step login.

## Tests

- **Unit:**
  - token issue/rotate/reuse/revoke;
  - the session check;
  - the permission map per role;
  - `BusinessAccess` for each role × branch limit;
  - the last-Owner and Owner-promotion rules;
  - optimistic version conflicts on role changes.
- **Migration:** run the P1.3 migration on a copy of production data
  (Neon branch). Compare counts: places = businesses, sum of `PlaceOwner`
  = memberships, one Owner per business that had owners.
- **API e2e (curl, as in M1.4):**
  - old-style login (no `refresh` support) still works;
  - refresh flow;
  - owner edits through memberships;
  - claim card on an owned business → Admin;
  - invites;
  - cross-business 404s;
  - admin routes with an app token.
- **Device:** JS build 4 on a phone. Sign in as owner, wait past 15
  minutes, edit hours (refresh happens), log out everywhere from another
  device.

## Deployment order

1. P1.1 API. No client changes; old tokens keep working.
2. P1.2: OTA build 4 and admin deploy (clients start using refresh).
3. P1.3 migration (`prisma migrate deploy`), checked with counts on
   production.
4. P1.4 API.
5. P1.5 API. The admin signs in again once.
6. P1.6 API + admin.
7. P1.7 after a week of P1.4 in production, after a Neon restore point.

## Rollback

- **P1.1/P1.2:** clients without `refresh` support keep getting 7-day
  tokens. Turning the opt-in off (env `REFRESH_TOKENS=off`) makes every
  client fall back to it.
- **P1.3:** additive tables and a nullable column. Rolling back the code
  leaves them unused.
- **P1.4:** `PlaceOwner` is frozen but kept until P1.7. A revert of P1.4
  restores ownership checks on it. Memberships created in between (new
  card claims) need a small re-sync script, written with P1.4.
- **P1.5:** a single guard swap; revert the PR.
- **P1.7** is the only irreversible step. It waits for a Neon restore
  point and a week of production use.

## Risks

- **Locking an owner out during the migration.** Mitigated by the count
  checks, by keeping `PlaceOwner` until P1.7, and by the e2e test with
  real owner accounts on a Neon branch.
- **A refresh race in the app.** Two requests refresh at once and one
  presents a rotated token, which would look like reuse. Mitigation: the
  client serialises refresh (one in flight, the others wait), and the
  server allows a 10-second grace for the just-rotated token.
- **An admin locked out by MFA.** Backup codes, plus a one-time
  server-side reset command documented in the runbook.
