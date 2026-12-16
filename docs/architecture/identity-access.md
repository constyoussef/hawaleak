# Identity and access

Status: **architecture track, 2026-12-10.** Decisions: ADR-038
(memberships and roles), ADR-039 (optional customer sign-in), ADR-041
(platform roles), ADR-045 (sessions). Labels: **EXISTING**,
**PROPOSED**, **FUTURE**, **UNKNOWN** (see the
[ecosystem overview](../product/ecosystem-overview.md)).

Related: [business platform](./business-platform.md) ·
[business lifecycle](./business-lifecycle.md) ·
[security and governance](./security-and-governance.md) ·
[backend domain architecture](./backend-domain-architecture.md)

## 1. What exists today

**EXISTING**, verified in code (P1.1–P1.6):

- **One account table.** `User` in `apps/api/prisma/schema/user.prisma`:
  `email?` (staff), `phone?` (owners), `password` (bcrypt), and one
  global `role` (`UserRole`: `USER`, `PLACE_OWNER`, `ADMIN`,
  `DATA_ENTRY`).
- **Sign-in flows** (`apps/api/src/modules/auth/`):
  - `POST /auth/login`: staff by email. Only `ADMIN` and `DATA_ENTRY`
    (`STAFF_ROLES` in `permissions.ts`); others get 403.
  - `POST /auth/owner/login`: owners by phone (`phone.ts` normalises it).
    A `PLACE_OWNER` or a `USER` (P2.8) can sign in; staff get 403.
  - `POST /auth/owner/signup`: phone and password, **no SMS code**
    (founder decision, 2026-12-10), behind `ONLINE_CLAIMS`, throttled 5
    per 10 minutes. Creates a plain `USER`, who can only file claims and
    drafts and answer transfers until an officer approves one (the role
    becomes `PLACE_OWNER` then, or when they create a draft). The
    officer's call to the listed phone is the real check. See the
    [security policy](../ai/security-policy.md#sign-up-without-an-sms-code-p28).
  - `POST /auth/owner/claim`: redeem a claim code and create or attach an
    owner account. The account becomes a member of the place's business.
  - `POST /auth/invite/accept`: the same flow for a business invite.
  - `POST /auth/login/mfa`, `/auth/login/mfa/setup` and
    `/auth/login/mfa/enable`: the second step of an admin-app sign-in
    (see Two-step sign-in below).
  - These routes are rate-limited (`@Throttle` in `auth.controller.ts`).
  - Every sign-in opens a `Session`. `X-Client-Supports: refresh` asks for
    a short access token plus a refresh token. `X-Client-App: admin` sets
    the audience to `admin`, `X-Client-App: business` to `business`
    (otherwise `app`).
  - `POST /account/password` and `POST /account/delete` (ADR-061, proposed):
    the person's own change of password (other sessions end, this one stays)
    and real deletion (the `User` row becomes an anonymised tombstone, memberships
    are removed, sessions revoked, the phone can register again). Refused
    for the Owner of a business that is not archived.
  - `POST /auth/refresh` rotates the refresh token, `POST /auth/logout`
    revokes the current session and `POST /auth/logout-all` every session
    of the account.
- **Tokens.**
  - Payload: `{ sub, role, email?, phone?, sid?, aud, amr? }`
    (`jwt-payload.ts`). `sid` is the session, `aud` is `app` or `admin`,
    and `amr` is `['pwd','otp']` after the second factor.
  - Clients that send `refresh` get a 15-minute access token
    (`ACCESS_TOKEN_TTL`) and a 30-day rotating refresh token, stored only
    as a hash. Presenting a spent refresh token again (after a 10 s grace
    for client races) revokes the whole session.
  - Other clients (installed apps, old admin sessions) get the legacy
    7-day token (`JWT_EXPIRES_IN`). It carries `sid` too, so it is
    revocable. Tokens issued before P1.1 have no `sid` and work until
    they expire. `REFRESH_TOKENS=off` sends everyone back to long tokens.
  - The [security policy](../ai/security-policy.md#authentication) has the
    details.
- **Per-request check.** `JwtStrategy` loads the session by `sid` and
  refuses a revoked one. It also replaces the token's `role` with the
  account's **current** role, so a demotion applies on the next call.
- **Authorization.**
  - Platform routes: `JwtAuthGuard` + `PermissionGuard` +
    `@Permission('…')`. The role-to-permission map is `auth/permissions.ts`;
    a route with the guard but no permission is refused.
    `ADMIN_AUDIENCE_ONLY` lists the permissions that need an `aud: admin`
    token (wrong audience: 401). Staff permissions accept `app`, `admin`
    and `business`; `business` is never more than `app`.
  - Business routes: the `BusinessAccess` service
    (`apps/api/src/modules/business/`) checks an active membership, the
    role's permission and the branch limit. No access, or another
    business, answers **404**.
  - `PlaceOwner` is frozen since P1.4 (no reads or writes) and is dropped
    in P1.7.
- **Two-step sign-in (admin app only).** TOTP plus backup codes
  (`auth/mfa/`). A correct password on the admin app gets a 5-minute
  challenge instead of tokens. `MFA_REQUIRED=on` makes admin-only
  permissions need `amr` with `otp`. Off by default until the founder has
  enrolled.
- **Token storage.**
  - Mobile: the OS secure store (`expo-secure-store`,
    `apps/mobile/src/store/useAuthStore.ts`), never AsyncStorage. The
    refresh token lives there too.
  - Admin: an encrypted NextAuth session (`apps/web/admin/src/auth.ts`,
    staff roles only). The proxy refreshes the access token.
- **Consumers have no accounts** (ADR-008). The legacy fields
  `loyaltyPoints` and `crowdUpdates` on `User` are pilot leftovers.

Gaps against the vision:

- Platform roles `REVIEWER` and Verification Officer don't exist yet.
  P2 reviews claims and drafts with the `claims.review` permission, held
  by `ADMIN` only, so a Verification Officer role can be added later
  without touching routes (ADR-041, D2).
- Customer accounts and phone OTP sign-in (ADR-039) are **FUTURE**; they
  wait for an SMS or WhatsApp provider (P6). Owner sign-up in P2.8 has no
  code step for the same reason: a phone on an account isn't verified.
- The mobile app is never asked for a second factor. Its tokens can't
  reach admin-only permissions; asking there needs a mobile release.
- MFA for business Owners is **UNKNOWN** (undecided).
- Removing a member does not revoke their sessions. Membership is
  checked on every business call instead.
- The Owner can't be changed by members; ownership changes only through
  an ownership transfer (P2.9, section 3).
- The Branch Manager's "own branch, roles below own" member management
  waits for P4. In P1 only Owners and Admins manage members.
- Sessions of long-token clients are still not cleaned up: the scheduler
  (P2.4, ADR-028) exists but has no session-cleanup job yet.
- `PlaceOwner` and the nullable `Place.businessId` go in P1.7.

## 2. Target model (PROPOSED)

One **identity** (`User`) per person across every product. What a person
may do comes from separate **authorization domains**, never from the
identity itself:

```mermaid
erDiagram
  User ||--o{ BusinessMembership : "member of"
  Business ||--o{ BusinessMembership : has
  BusinessMembership ||--o{ MembershipBranch : "limited to"
  Place ||--o{ MembershipBranch : "branch"
  Business ||--o{ Place : "branches"
  User ||--o| PlatformStaff : "may be"
  PlatformStaff }o--|| PlatformRole : has
  PlatformRole }o--o{ Permission : grants
  User ||--o| RiderProfile : "may be"
  User ||--o| CustomerProfile : "may be"
```

| Domain | Who | Where it lives | Status |
| :--- | :--- | :--- | :--- |
| Consumer | Anyone; signed in only to order | `CustomerProfile` (addresses, phone verified) | **PROPOSED** (ADR-039) |
| Business | Owner, Business Admin, Branch Manager, Editor, Staff, Viewer | `BusinessMembership` (+ optional branch limits) | **EXISTING** (ADR-038, P1.4) |
| Platform | ADMIN, REVIEWER, Verification Officer; more when needed | `@Permission` map in code (ADMIN, DATA_ENTRY) | **EXISTING** in part (ADR-041, P1.5); REVIEWER and Verification Officer **PROPOSED** |
| Rider | Approved riders | `RiderProfile` with verification status | **EXISTING** in part: the table (P7.0.1) and sign-in (P7.0.2, ADR-042); tasks and events are P7.0.3 |

Rules:

1. Authentication proves who you are, not what you may do. Every
   sensitive call checks the domain it touches.
2. Domains never imply each other. A business Owner has no platform
   permission, a platform ADMIN is not a member of any business unless
   added, and a rider sees only their own tasks.
3. **Compatibility (ADR-034).** `UserRole` stays for installed apps during
   the migration. `PLACE_OWNER` becomes "has at least one membership".
   `ADMIN` and `DATA_ENTRY` map to platform roles. The column is removed
   only after old app builds are below the minimum version.
   *As built:* `UserRole` stays, and `PLACE_OWNER` still means "owner-mode
   account" for old builds. What a person may do on a business comes from
   their membership, and on the platform from the permission map.

## 3. Business roles and permissions (EXISTING, P1.4)

Roles are fixed sets of permissions; custom roles are **FUTURE**. The map
is in code (`apps/api/src/modules/business/business-permissions.ts`) and
`BusinessAccess` applies it. The table below is the proposal; deviations
as built are listed after the rules.

| Permission | Owner | Business Admin | Branch Manager¹ | Editor¹ | Staff¹ | Viewer |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| View business and insights | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Edit business profile | ✓ | ✓ | — | — | — | — |
| Edit branch info, hours, open/closed | ✓ | ✓ | ✓ | ✓ | — | — |
| Edit catalog, prices, offers | ✓ | ✓ | ✓ | ✓ | — | — |
| Handle orders (accept, prepare, hand over) | ✓ | ✓ | ✓ | — | ✓ | — |
| Add branches | ✓ | ✓ | — | — | — | — |
| Invite or remove members (not the Owner) | ✓ | ✓ | own branch, roles below own | — | — | — |
| Change roles | ✓ | ✓ (not Owner) | — | — | — | — |
| Transfer ownership | ✓ (via workflow) | — | — | — | — | — |
| Archive the business | ✓ | — | — | — | — | — |

¹ Can be limited to some branches (`MembershipBranch`). Without limits,
the role covers all branches.

Rules:

- **Ownership is not a regular role change.** It moves only through the
  ownership transfer workflow ([business lifecycle](./business-lifecycle.md#7-ownership-transfer-existing-p29)).
  A business has exactly one Owner. Today's co-owners are migrated
  (decided 2026-12-10): the co-owner who redeemed a card first becomes
  Owner, the others become Business Admins.
- **Membership states:** `INVITED → ACTIVE → SUSPENDED → REMOVED`.
  Removing a member revokes their sessions for that business at once
  (section 5).
- **Concurrent updates:** role and membership changes use the row's
  version (optimistic concurrency). The last Owner can't be removed or
  demoted.
- **Every change is audited:** who, whom, old role, new role, when.

**As built (P1.4), where it differs from the proposal:**

- The Branch Manager's "own branch, roles below own" member management
  waits for P4. Only Owners and Admins invite, remove or change members.
- Only Branch Managers, Editors and Staff can have a branch limit
  (footnote ¹). A limit on another role is a 400.
- The Owner can't leave or be removed by members (409). Only the admin
  panel removes an Owner, and it promotes the oldest Admin. Ownership
  changes through a transfer (P2.9, below).
- One active Owner per business is enforced by a partial unique index.
- **Removing a member does not revoke their sessions.** Membership is
  checked on every business call, so the next call answers 404.
- Invites are rows in `BusinessInvite` (a code, valid 7 days, single
  use); accepting one creates the membership. A `REMOVED` member who
  comes back by card or invite gets the same row back.
- Role and branch changes carry the row's `version`; a stale one is 409.
- Co-owners were migrated as decided: the earliest became Owner, the rest
  Admins. Claim cards add Owner (if none) or Admin, up to 3 card-created
  members per business.

**As built (P2):** the business role map gained `business.hide` (Owner
only); `ownership.transfer` (Owner only) and `business.archive` (Owner
only) already existed. An approved online claim adds an Owner only when
the business has none; otherwise it opens a disputed transfer. Memberships
now also record `source` `OWNER_DRAFT`, `ONLINE_CLAIM` and `TRANSFER`.
A transfer completion makes the previous Owner a Business Admin (or
removes them), makes the recipient Owner, and upgrades them to
`PLACE_OWNER`, in one transaction with the `version` guards, so the
"exactly one Owner" index never sees two. Routes and states are in
[business lifecycle §7](./business-lifecycle.md#7-ownership-transfer-existing-p29).

## 4. Platform roles (EXISTING in part, ADR-041)

| Permission (examples) | ADMIN | REVIEWER | Verification Officer |
| :--- | :---: | :---: | :---: |
| Manage categories, areas, settings | ✓ | — | — |
| Edit any place / business | ✓ | — | — |
| Review collector submissions, re-checks, reports | ✓ | ✓ | — |
| Review claims and business verification | ✓ | — | ✓ |
| View claim evidence | ✓ | — | ✓ (assigned claims only) |
| Manage staff accounts and roles | ✓ | — | — |
| Revert changes | ✓ | — | — |

**As built (P1.5):** only `ADMIN` and `DATA_ENTRY` exist. Routes use
`@Permission('…')` and the map in `auth/permissions.ts`:

- staff (`ADMIN`, `DATA_ENTRY`): `places.view_internal`, `places.write`,
  `doctors.write`, `claims.issue`, `uploads.presign`;
- `ADMIN` only, and only with an `aud: admin` token: `places.delete`,
  `doctors.delete`, `owners.manage`, `areas.manage`,
  `categories.manage`, `users.manage`, `changes.review`, `usage.view`,
  `plan.manage` (plan checklist writes), `ops.sentry_test`, `account.mfa`;
- `PLACE_OWNER`: `owner.places`, `business.access`, `uploads.presign`,
  and (P2) `claims.submit`, `business.create_draft`, `transfers.respond`,
  and (business plan M2) `business.mine`;
- `USER` (an account signed up in the app, P2.8): only `claims.submit`,
  `business.create_draft`, `transfers.respond` and `business.mine`
  (`GET /me/businesses`, so a shop owner still registering sees their
  drafts and review states; the list is empty until a membership exists);
- P2 added to the `ADMIN`-only, admin-token group: `business.suspend`,
  `business.archive`, `claims.review` (claim review and evidence),
  `business.review` (reserved for a Verification Officer role, no route
  uses it yet) and `transfers.decide`. Staff never hold the three app
  permissions.

REVIEWER and Verification Officer are added when M2 needs them. The
claim review that the table above gives to a Verification Officer is
`claims.review`, held by `ADMIN` only for now; there is no per-claim
assignment.
Access for every route is held by `route-access.spec.ts`. The security
policy has the staff matrix.

Super Admin, Moderator, Support Agent and Analyst are **FUTURE**. They
are created when someone holds them, as new permission sets; no code
change is needed per role beyond new permissions.

## 5. Sessions (EXISTING, ADR-045)

```mermaid
sequenceDiagram
  participant App
  participant API
  App->>API: sign in (phone/email + password; OTP is FUTURE)
  API-->>App: access token (15 min, aud=app) + refresh token (rotating)
  App->>API: calls with access token
  App->>API: refresh (old refresh token)
  API-->>App: new pair, old refresh token revoked
  Note over API: reuse of a spent refresh token → revoke the whole session
```

- **Audiences.** **EXISTING:** `app`, `admin` and `business` (P4.1.1,
  sent by the business app). A `business` token has the same permissions
  as an `app` token for that user and role, and can't use admin-only
  permissions (401). `delivery` is **EXISTING** (P7.0.2): signed only by
  `POST /rider/auth/login`, never chosen by a client header (`X-Client-App:
  delivery` is ignored, so it means `app`). It reaches only `/rider/*`;
  every platform permission refuses it (401). The rest (`consumer`,
  `dashboard`) are **PROPOSED**.
- **Refresh tokens** are stored hashed (sha256), 30 days, rotated on every
  use, with a 10 s grace for client races. A `Session` row holds the
  audience, user agent and `mfaAt`. Sessions are revoked one by one
  (`logout`), per account (`logout-all`), or by refresh-token reuse. Per
  membership is not built (see section 3).
- **Business context.** The business is a request parameter
  (`/businesses/:businessId/...`), never a claim in the token. A role
  change therefore applies on the next call, with no new token needed.
- **MFA** (TOTP plus backup codes) is built for `ADMIN` on the admin app
  (P1.6). It is optional until `MFA_REQUIRED=on`. The mobile app is never
  asked. **UNKNOWN:** whether to offer it to business Owners.
- **Rider sign-in** is **EXISTING** (P7.0.2, behind the `RIDERS` flag):
  phone and password, with the account created by an admin, and no OTP.
  **Customer sign-in** will use a phone number with an OTP.
  **UNKNOWN:** the SMS/WhatsApp provider.
- **Compatibility.** The old 7-day tokens are accepted until the minimum
  app version passes the release that brought refresh tokens (ADR-034).
  Mobile `JS_BUILD` 4 and the admin already use refresh tokens.

## 6. Rider authorization

**EXISTING** (P7.0.2) for sign-in and the guard; the task rules below are
P7.0.3. A rider account works only while `RiderProfile.status = ACTIVE` (after
verification), checked **on every call** by `RiderGuard`, so a suspended
rider gets 401 on the next request even with a live token, and suspending
also revokes their sessions. `/rider/*` needs an `aud: delivery` token (other
audiences get 401), and while `mustChangePassword` is set every rider route
except the password change answers 403 `PASSWORD_CHANGE_REQUIRED`. A rider may read and update **only tasks assigned to them**,
and only along valid status transitions
([delivery platform](./delivery-platform.md#4-delivery-state-machine)).
Location is sent only while on shift.

## 7. Tests the implementation must have

- Tenant isolation: a member of business A gets 404 for every business B
  endpoint, including list filters and IDs in bodies.
- Branch limits: a Branch Manager limited to branch 1 can't edit branch 2.
- Ownership: claims and invites never create a second Owner, and the last
  Owner can't leave.
- Revocation: after removal or refresh-token reuse, the next call fails.
- Domain separation: an Owner's token gets 401, 403 or 404 on admin endpoints,
  and a rider's on business endpoints.
- Compatibility: old app builds keep working until the version gate
  moves.

Where they are (`apps/api/src/modules/`):

- `auth/sessions.service.spec.ts`, `auth/jwt.strategy.spec.ts`: session
  check, refresh rotation and reuse, revocation, current role.
- `auth/route-access.spec.ts`: every route, role and audience against the
  permission guard, including the MFA-required mode.
- `auth/auth.service.spec.ts`, `auth/auth-owner.spec.ts`,
  `auth/client-context.spec.ts`: sign-in, claims, invites, client headers.
- `auth/mfa/mfa.service.spec.ts`, `auth/mfa/mfa-helpers.spec.ts`: TOTP
  (RFC 6238 vectors), backup codes, lockout, replay.
- `business/business-permissions.spec.ts`: the role table row by row, and
  role by branch limit.
- `business/businesses.service.spec.ts`: 404 across businesses, last
  Owner, promotion, version conflicts, invites.

- `riders/rider.guard.spec.ts`, `riders/riders.service.spec.ts`,
  `riders/riders-flag.spec.ts`: the rider guard (audience, ACTIVE on every
  call, password gate), sign-in, suspension, the `RIDERS` flag. The
  `delivery` audience against every route is in `auth/route-access.spec.ts`.

Still to do: the cross-app (business app) cases, which wait for that app.
