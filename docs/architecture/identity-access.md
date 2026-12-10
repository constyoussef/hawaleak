# Identity and access

Status: **architecture track, 2026-12-10.** Decisions: ADR-038
(memberships and roles), ADR-039 (optional customer sign-in), ADR-041
(platform roles), ADR-045 (sessions, proposed). Labels: **EXISTING**,
**PROPOSED**, **FUTURE**, **UNKNOWN** (see the
[ecosystem overview](../product/ecosystem-overview.md)).

Related: [business platform](./business-platform.md) ·
[business lifecycle](./business-lifecycle.md) ·
[security and governance](./security-and-governance.md) ·
[backend domain architecture](./backend-domain-architecture.md)

## 1. What exists today

**EXISTING**, verified in code:

- **One account table.** `User` in `apps/api/prisma/schema/user.prisma`:
  `email?` (staff), `phone?` (owners), `password` (bcrypt), and one
  global `role` (`UserRole`: `USER`, `PLACE_OWNER`, `ADMIN`,
  `DATA_ENTRY`).
- **Sign-in flows** (`apps/api/src/modules/auth/`):
  - `POST /auth/login`: staff by email. Only `ADMIN` and `DATA_ENTRY`
    (`STAFF_ROLES` in `roles.decorator.ts`); others get 403.
  - `POST /auth/owner/login`: owners by phone (`phone.ts` normalises it).
  - `POST /auth/owner/claim`: redeem a claim code and create or attach an
    owner account.
  - All three are rate-limited (`@Throttle` in `auth.controller.ts`).
- **Tokens.** One JWT access token, `JWT_EXPIRES_IN` default `7d`
  (`auth.module.ts`). Its payload is `{ sub, role, email?, phone? }`
  (`jwt-payload.ts`). There is no refresh token and no revocation; the
  [security policy](../ai/security-policy.md#authentication) records this.
- **Authorization.** `JwtAuthGuard` + `RolesGuard` + `@Roles(...)` check
  the global role. Owner scope is checked server-side by one helper in
  `OwnerService`: a `PlaceOwner` row for the token's `sub`, and anything
  else returns 404.
- **Token storage.**
  - Mobile: the OS secure store (`expo-secure-store`,
    `apps/mobile/src/store/useAuthStore.ts`), never AsyncStorage.
  - Admin: an encrypted NextAuth session (`apps/web/admin/src/auth.ts`,
    staff roles only).
- **Consumers have no accounts** (ADR-008). The legacy fields
  `loyaltyPoints` and `crowdUpdates` on `User` are pilot leftovers.

Gaps against the vision:

- Roles are per account, not per business or branch.
- No revocation: a removed owner's token stays valid until it expires.
  The owner helper limits the damage by returning 404 once the
  `PlaceOwner` row is gone.
- No token audience per app.
- No two-step login (MFA).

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
| Business | Owner, Business Admin, Branch Manager, Editor, Staff, Viewer | `BusinessMembership` (+ optional branch limits) | **PROPOSED** (ADR-038) |
| Platform | ADMIN, REVIEWER, Verification Officer; more when needed | `PlatformRole` → permissions | **PROPOSED** (ADR-041) |
| Rider | Approved riders | `RiderProfile` with verification status | **FUTURE** (ADR-042) |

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

## 3. Business roles and permissions (PROPOSED)

Roles are fixed sets of permissions; custom roles are **FUTURE**.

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
  ownership transfer workflow ([business lifecycle](./business-lifecycle.md#5-ownership-transfer)).
  A business has exactly one Owner. **UNKNOWN:** whether co-owners stay
  as several Owners or become Business Admins. Today's co-owners are
  migrated as Owner + Business Admins, decided per business with the
  founder.
- **Membership states:** `INVITED → ACTIVE → SUSPENDED → REMOVED`.
  Removing a member revokes their sessions for that business at once
  (section 5).
- **Concurrent updates:** role and membership changes use the row's
  version (optimistic concurrency). The last Owner can't be removed or
  demoted.
- **Every change is audited:** who, whom, old role, new role, when.

## 4. Platform roles (PROPOSED, ADR-041)

| Permission (examples) | ADMIN | REVIEWER | Verification Officer |
| :--- | :---: | :---: | :---: |
| Manage categories, areas, settings | ✓ | — | — |
| Edit any place / business | ✓ | — | — |
| Review collector submissions, re-checks, reports | ✓ | ✓ | — |
| Review claims and business verification | ✓ | — | ✓ |
| View claim evidence | ✓ | — | ✓ (assigned claims only) |
| Manage staff accounts and roles | ✓ | — | — |
| Revert changes | ✓ | — | — |

Super Admin, Moderator, Support Agent and Analyst are **FUTURE**. They
are created when someone holds them, as new permission sets; no code
change is needed per role beyond new permissions.

## 5. Sessions (PROPOSED, ADR-045)

```mermaid
sequenceDiagram
  participant App
  participant API
  App->>API: sign in (phone/email + password, or OTP)
  API-->>App: access token (15 min, aud=app) + refresh token (rotating)
  App->>API: calls with access token
  App->>API: refresh (old refresh token)
  API-->>App: new pair, old refresh token revoked
  Note over API: reuse of a revoked refresh token → revoke the whole family
```

- **Audiences.** Each app has its own: `consumer`, `business`, `delivery`,
  `admin`, `dashboard`. A business token can't call admin endpoints.
- **Refresh tokens** are stored hashed with the device and the app. They
  can be revoked per device, per user (password change, account
  disabled), or per membership.
- **Business context.** The business is a request parameter
  (`/businesses/:businessId/...`), never a claim in the token. A role
  change therefore applies on the next call, with no new token needed.
- **MFA** (TOTP) is required for platform roles. **UNKNOWN:** whether to
  offer it to business Owners.
- **Customer and rider sign-in** use a phone number with an OTP.
  **UNKNOWN:** the SMS/WhatsApp provider.
- **Compatibility.** The old 7-day tokens are accepted until the minimum
  app version passes the release that brought refresh tokens (ADR-034).

## 6. Rider authorization (FUTURE)

A rider account works only while `RiderProfile.status = ACTIVE` (after
verification). A rider may read and update **only tasks assigned to them**,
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
- Domain separation: an Owner's token gets 403 or 404 on admin endpoints,
  and a rider's on business endpoints.
- Compatibility: old app builds keep working until the version gate
  moves.
