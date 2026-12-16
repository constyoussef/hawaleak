# Security Policy

Read this for anything touching auth, permissions, PII, crowd-report
verification, the admin module, or direct database access.

## Authentication

- Passport JWT strategy (`AuthGuard('jwt')`) for authenticated routes,
  `PermissionGuard` + `@Permission('…')` for role checks (P1.5): routes name
  a platform permission, and the code-defined map in
  `auth/permissions.ts` says which roles hold it. A route with the guard
  but no permission is refused. Payload
  `{ sub, role, email?, phone?, sid?, aud, amr? }`: staff tokens carry the email,
  owner tokens the phone. Nothing may assume an email exists for non-staff.
- **Sessions (P1.1, ADR-045):** every sign-in opens a `Session` row; the
  token's `sid` names it.
  - **Per request:** `JwtStrategy` loads the session and refuses a revoked
    one. It also replaces the token's `role` with the account's
    **current** role, so a demoted account loses access on its next call.
    A staff session also ends if the account is no longer staff, and an
    owner session if it is neither a `PLACE_OWNER` nor a `USER` (P2.8). Tokens without `sid`
    (issued before P1.1) are accepted until they expire.
  - **Token lifetimes:** a client sending `X-Client-Supports: refresh`
    gets a 15-minute access token (`ACCESS_TOKEN_TTL`) plus a refresh
    token. Others (installed apps, old admin) get the long token
    (`JWT_EXPIRES_IN`, 7 days) as before. `REFRESH_TOKENS=off` sends
    everyone back to long tokens.
  - **Refresh tokens:** 256-bit random, stored only as sha256, valid 30
    days (`REFRESH_TOKEN_DAYS`). `POST /auth/refresh` (throttled 30/min)
    spends one and returns a new pair. A spent token shown again more than
    10 s later revokes the whole session (`refresh_reuse`); within 10 s it
    is treated as a client race.
  - **Sign-out:** `POST /auth/logout` revokes the current session;
    `POST /auth/logout-all` revokes every session of the account.
  - **Audience:** `X-Client-App: admin` sets `aud: admin`,
    `X-Client-App: business` sets `aud: business` (the business app),
    anything else `aud: app`; refresh keeps the session's audience.
    `aud: delivery` is **never read from the header** (`X-Client-App:
    delivery` means `app`): only `POST /rider/auth/login` sets it, on the
    server, so no other sign-in can mint a delivery token. A `delivery`
    token is refused by `PermissionGuard` for every permission (401), and
    `/rider/*` refuses every other audience (401).
    `business` holds exactly what `app` holds for the same user and role
    (owner, business, claim, transfer and upload routes), and the admin-only
    routes refuse it like `app`. It is stored as a plain string on
    `Session`. It only ever narrows what a token can do. **ADMIN-only routes** (rows with ✅ only under `ADMIN` in
    the staff matrix below) need an `aud: admin` token: an `ADMIN` with an
    app token, or one from before P1.1 with no `aud`, gets **401** and
    signs in again through the admin. Routes open to `DATA_ENTRY` accept
    either audience, because field staff collect places in the app.
  - **Two-step sign-in (P1.6):** TOTP (RFC 6238: SHA-1, 6 digits, 30 s,
    ±1 step) plus 8 one-time backup codes.
    - **Storage:** the secret is sealed with AES-256-GCM under `MFA_KEY`
      (32 bytes, env only; unset means it can't be turned on, 503). Backup
      codes are stored as sha256 salted with the account id.
    - **Settings:** `/auth/mfa/*` needs `account.mfa` (`ADMIN`, admin app
      only). Turning it on needs a correct first code. It ends every
      other session of the account and marks the current one as checked.
      New backup codes and turning it off need a code. Off is refused
      while it is required.
    - **Sign-in:** only admin-app sign-ins are asked. A correct password
      then gets `{ mfa: 'verify', mfaToken }` instead of tokens.
      `POST /auth/login/mfa` takes the token and a code (or a backup code)
      and opens a session with `mfaAt` set; its tokens carry
      `amr: ['pwd','otp']`, kept on refresh. The `mfaToken` lasts 5 min.
      It is signed with a key derived from `JWT_SECRET` but different
      from it, so it never passes as an access token.
    - **Code limits:** each code is used once (its time step must be
      newer than the last accepted one), and each backup code once. 5
      wrong codes in a row lock code entry for 15 minutes (429). The code
      routes are also throttled to 5/min per IP. A wrong code is 401 at
      sign-in and 400 in settings, because the admin reads a 401 as
      "session over".
    - **Mobile app:** never asked. Its tokens (`aud: app`) can't reach
      admin-app permissions, so an `ADMIN` there has field-staff rights
      only.
    - **`MFA_REQUIRED=on`** (rollout, after the founder enrolled):
      admin-app permissions also need `amr` with `otp` (otherwise 401,
      and the admin signs in again). An `ADMIN` without it gets
      `{ mfa: 'enroll' }` at sign-in and sets it up there
      (`/auth/login/mfa/setup`, `/enable`). The next code then finishes
      the sign-in.
    - **Lockout:** an admin with no backup codes left is reset with
      `pnpm --filter @hawaleak/api mfa:reset <email> --reason "…"`. This
      runs on the server, after confirming the person out of band
      (`deploy/vps/RUNBOOK.md` §10), and writes an `mfa.reset` audit event.
  - **Clients (P1.2):**
    - The mobile app (JS build 4+) sends `refresh`. On a 401 it refreshes
      once, with one refresh in flight at a time (`src/lib/refresh.ts`),
      and retries. It signs out only when the refresh is refused or there
      is no refresh token. A network error keeps the session. "Sign out"
      calls `POST /auth/logout` first.
    - The admin sends `refresh` and `X-Client-App: admin`. Only the proxy
      refreshes, in the NextAuth `jwt` callback, a minute before expiry:
      server components can't write the cookie, so a refresh there would
      spend the token and lose the new one (`src/lib/auth/proxy-scope.ts`).
      When `apiFetch` gets a 401, it redirects to `/api/session-ended`,
      which clears the NextAuth session (same-site requests only). Sign-out
      revokes the API session.
  - **Own account (ADR-061, proposed):** `POST /account/password` and
    `POST /account/delete`, permission `account.manage` (`USER` and
    `PLACE_OWNER` only; staff and `delivery` tokens never), throttled like
    sign-in (10/min per IP). Both need the current password; a wrong one is
    **400 `INVALID_PASSWORD`**, never 401 (clients sign out on 401). A
    password change ends every other session and keeps the current one.
    Deletion anonymises the `User` row in place (`deletedAt`, no phone, email
    or usable password), removes memberships, revokes every session and
    frees the phone to register again. It is refused for the Owner of a
    business that is not archived (409 `SOLE_OWNER`), staff (403
    `INTERNAL_ACCOUNT`) and riders (409 `RIDER_ACCOUNT`). Audit events carry
    ids only, never a phone.
- `POST /auth/login` admits **staff only** (`ADMIN`, `DATA_ENTRY`) and
  returns 403 for `USER`/`PLACE_OWNER`. There is no public sign-up: the first
  `ADMIN` comes from `prisma db seed` (`SEED_ADMIN_EMAIL` /
  `SEED_ADMIN_PASSWORD`), and further staff accounts are created by an
  admin via `POST /users/staff`. Passwords are bcrypt-hashed; user queries
  select explicit fields and never return `password`.
- **Where tokens live:**
  - Mobile: memory plus the OS secure store (`expo-secure-store`: iOS
    Keychain / Android Keystore), so staff stay signed in out in the field.
    The refresh token is kept the same way. **Never AsyncStorage.**
  - Web: the encrypted NextAuth session cookie (access and refresh token),
    never copied onto the session object.
  - Never `localStorage` or `sessionStorage`.
  - Never expose `DATABASE_URL`, `JWT_SECRET` or R2 keys to any client
    bundle.
- **Staff field tool** (mobile `app/staff/*`): ADMIN / DATA_ENTRY only,
  enforced by the API. The UI guard is UX. Collection metadata
  (`source`, `collectedAt`, `collectedBy`) is set by the server from the
  token, never accepted from the request body. `POST /uploads/presign` is
  for staff **and place owners** (owners upload their own place photos),
  accepts images only (jpeg/png/webp), and its URLs expire in 5 minutes.
  Admitting `PLACE_OWNER` was the one widening made for owner mode.

## Owner login and claim flow

- Owners have no open sign-up. They get in by a **claim code** that staff
  issue per place (`POST /places/:id/claim-code`, staff only) and hand
  over on a card, or by the phone-and-password sign-up behind the
  `ONLINE_CLAIMS` flag (see
  [Sign-up without an SMS code](#sign-up-without-an-sms-code-p28)).
- Codes: 8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O/1/I/L),
  generated with `crypto.randomInt` (never `Math.random`), shown as
  `XXXX-XXXX`. Only the **sha256 hash** is stored; the plain code is
  returned once and never stored or logged.
- **One-time, 30-day expiry, revocable.** Issuing a new code revokes the
  place's earlier unused ones. Redeeming runs in one transaction with an
  `updateMany` guarded on `usedAt: null, revokedAt: null, expiresAt > now`
  and requires `count === 1` (race-safe). The same transaction first locks
  the place row and then its business (`FOR UPDATE`), then refuses with a
  409 **without consuming the code** if the user is already a member of the
  business (`Already an owner of this place`) or it already has 3
  card-created members (`This place already has the maximum number of
  owners`), and finally creates the membership (P1.4): **Owner** if the
  business has no active Owner, else **Business Admin**, audited. A 409
  rolls back a just-created account. A claim adds a member; it never
  replaces one, and issuing a new code never affects existing members.
- **Business invites** (P1.4) use the same code mechanics: an Owner or
  Admin creates one with `POST /businesses/:id/invites` (role and branch
  limit; never Owner), valid **7 days**, single use, only the hash stored.
  `POST /auth/invite/accept {code, phone, password}` follows the claim
  flow (same 400 for bad codes, same account rules, 409 `Already a member
  of this business` without consuming the invite).
- `POST /auth/owner/claim {code, phone, password}`: a new phone creates a
  `PLACE_OWNER` (bcrypt); an existing phone must be a `PLACE_OWNER` with
  the right password (else 401). Staff accounts can never be claimed into.
  Unknown/used/revoked/expired codes all give the same 400
  `Invalid or expired code`. Two first-time claims racing on the same new
  phone: the unique index stops the second account and it gets a 409.
- `POST /auth/owner/login {phone, password}`: phones are normalised to
  `+201XXXXXXXXX` (Arabic digits accepted). Unknown phone and wrong
  password give the same 401 (a dummy bcrypt compare keeps timing alike);
  staff accounts get 403. `PLACE_OWNER` and `USER` (P2.8) are admitted.
- **Rate limits** (`@nestjs/throttler`, per client IP, applied only to
  these routes, not globally): staff login and owner login 10/min, owner
  claim and invite accept 5/min, owner sign-up 5 per 10 minutes. Behind nginx / Render the IP comes from `X-Forwarded-For`,
  so `main.ts` sets `trust proxy` to 1 hop.

### Sign-up without an SMS code (P2.8)

**Decision (founder, 2026-12-10):** `POST /auth/owner/signup {phone,
password}` creates an account with a phone and a password and **no SMS
code**, because no SMS or WhatsApp provider exists yet. A phone is not
proven to belong to the person. What makes it acceptable:

- **Flag.** It is behind `ONLINE_CLAIMS` (404 while off, before the
  throttler) and off by default.
- **Throttle.** 5 per 10 minutes per client IP.
- **A plain `USER`.** The account is not an owner. It holds only
  `claims.submit`, `business.create_draft` and `transfers.respond`: it can
  file claims and drafts and answer transfers, and can't touch any
  business, upload through `/uploads/presign`, or reach staff routes.
  It becomes `PLACE_OWNER` only when it creates a draft or an officer
  approves its claim. (A draft is private and never public until an
  officer approves it.)
- **The officer's call is the real check.** Approval of a claim on a place
  with a listed phone needs the phone check `CONFIRMED` (422
  `PHONE_CHECK_REQUIRED`); the officer calls the number already on the
  place, never one the claimant gives. No approval is automatic.
- **Same rules as a card sign-up** for the phone format and password; a
  taken phone gets 409 for any account type.
- **Audited.** `user.signed_up` writes an `AuditEvent`.

An SMS code can be added later without changing the screens. Until then,
a phone number on an account isn't a verified phone. Don't treat it as
one (for example for recovery or messaging).

## Claim evidence and online claims (P2.4–P2.8)

- **Private bucket.** Claim photos live in a second R2 bucket
  (`R2_EVIDENCE_BUCKET`) with **no public domain**. Public place photos
  stay in the other bucket under `places/`. Never put evidence in the
  public bucket and never serve it through `R2_PUBLIC_BASE_URL`.
- **Upload.** `POST /claims/evidence` (`claims.submit`) returns a
  presigned PUT valid 5 minutes, `image/jpeg` only, at most 8 MB (the
  length is signed, so R2 refuses another size). The key is chosen by the
  server, `evidence/<claimantId>/<uuid>.jpg`; a claim may only point at its
  own claimant's keys.
- **Who can read.** Only `claims.review` holders (ADMIN, admin app) get a
  signed GET, valid 5 minutes, from `GET /platform/claims/:id/evidence`.
  Each view writes an `evidence.viewed` `AuditEvent`. The claimant never
  gets the photo, the EXIF position or the distances back; owners and
  `DATA_ENTRY` can't read it.
- **Retention.** The `evidence-retention` job deletes the photo 90 days
  after the decision and sets `evidenceDeletedAt`.
- **Distance is information, not a gate.** The server reads EXIF GPS and
  computes distances from the client GPS and from EXIF, and shows them to
  the officer with warnings above 150 m. It never accepts or rejects by
  distance, because both can be faked. This does **not** change the
  crowd-report rule below, which is a different feature.
- **The app takes the photo with the camera**, no gallery, and a photo
  older than 24 hours or dated in the future is refused.
- **Limits.** One open claim per user per business, 3 claims or draft
  submissions per user per day, 5 open claims per business, a 7-day wait
  after a rejection.
- **Flag.** The claimant, draft and sign-up routes return 404 unless
  `ONLINE_CLAIMS=on`. The officer routes (`platform/claims`) don't depend
  on it.

## Ownership transfers (P2.9)

- Ownership changes hands **only** through a transfer; a claim never
  replaces an existing Owner. Approving a claim on an owned business
  opens a transfer in `DISPUTED` for the admin to decide.
- After the recipient accepts, there is a **cooling-off** (default 72
  hours, `TRANSFER_COOLING_OFF_HOURS`, shortened only for end-to-end
  tests) in which either side can object. An objection goes to the admin.
  A transfer not accepted within 7 days is cancelled.
- One open transfer per business (a partial unique index). The transfer
  moves roles in one transaction under the business lock; the Owner is
  never removed without the recipient taking the role; if the Owner changed
  since the transfer was made, it goes to the admin instead of completing.
- The recipient is found by phone and must already have a non-staff
  account. Staff and unknown numbers get the same answer.
- A transfer's other party is shown with a masked phone.
- Every step writes an `AuditEvent`; admin decisions need a reason.

## Owner role scope

- Since P1.4 a place belongs to a **business**, and people act on it
  through a **business membership** (roles and permissions in
  [identity-access §3](../architecture/identity-access.md#3-business-roles-and-permissions-existing-p14),
  a fixed map in `business-permissions.ts`). `PlaceOwner` is frozen (no
  reads or writes) until it is dropped in P1.7.
- One `BusinessAccess` service answers every business check: an
  **active** membership whose role has the permission and whose branch
  limit (if any) includes the place. Owner-mode routes need "edit
  branches" (Owner, Admin, Branch Manager, Editor). Anything else, other
  businesses and missing ids included, is **404**, never 403. Membership
  is checked on every call, so a removed member gets 404 on their next
  call without a session revoke.
- Exactly one active Owner per business (a partial unique index). The
  Owner role is never given or taken by a role change or an invite; the
  Owner can't be removed by members and can't leave (the way out is an
  ownership transfer, P2.9). Role and branch changes carry the row's `version` (409 when
  stale). Every membership change writes an `AuditEvent`.
- Only `ADMIN` can list a place's members through the owners panel (phone
  **masked**, e.g. `+20 10•••••678`) or remove one; removing the Owner
  promotes the oldest Business Admin (audited). Inside a business, only
  Owners and Admins list members, with phones masked except the caller's
  own. No public response includes members.
- Editable by an owner: `phone`, `whatsapp`, `coverImage`, `images` (max
  10 URLs), `menuUrl`, `offerings` (max 300), `hasDelivery`; weekly hours
  and exceptions; a temporary open/closed override (at most 24 h, always
  with an end time); fee, booking and hours of doctors who already
  practise at their clinic. Everything else (name, type, location, notes,
  owner, doctors themselves) is staff-only. The update DTO whitelists
  these fields and the service copies them one by one.
- **Owner photos must be our own uploads:** `coverImage` and `images`
  must start with `<R2_PUBLIC_BASE_URL>/places/` (what presign returns),
  so a public profile never shows an arbitrary hotlinked image. `menuUrl`
  may be any http(s) link (e.g. a Facebook menu).
- The override only changes the computed `openStatus`; the raw override
  fields are stripped from public responses.

## Crowd-report verification (the core trust boundary)

- Every `CrowdUpdate` must carry a `verificationMethod`
  (`GPS` | `WIFI` | `QR`).
- **Server-side GPS validation is mandatory.** The API must check submitted
  coordinates against the place's geofence (≤100m radius) before accepting
  a submission. Never trust client-only GPS — this rule has no exceptions
  and no "temporary" bypasses.
- **Points are awarded server-side** in the same transaction as the
  accepted update (`GPS` 5 / `WIFI` 8 / `QR` 10). Rate limit: at most 1
  crowd update per user per place per 30 minutes. Never compute or increment
  loyalty points on the client.

## Admin modules

Anything touching `apps/web/admin` or admin-only API endpoints is a
security-sensitive change, not a routine feature change — flag it
explicitly and be conservative about scope.

Staff role matrix — enforced by the API's `PermissionGuard` (a test,
`route-access.spec.ts`, holds every route to this table), mirrored (not
replaced) by the admin UI:

| Endpoint | Public | `DATA_ENTRY` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| `GET /places`, `/places/:id`, `/places/reels`, like/save | ✅ | ✅ | ✅ |
| `GET /places/stats`, `POST /places`, `PATCH /places/:id` | — | ✅ | ✅ |
| `DELETE /places/:id` | — | — | ✅ |
| `GET /users`, `POST /users/staff` | — | — | ✅ |
| `GET /places/:id/owners`, `DELETE /places/:id/owners/:userId` | — | — | ✅ |
| `GET /categories` (active categories and definitions) | ✅ | ✅ | ✅ |
| `GET /categories/all`, `POST/PATCH /categories`, `POST/PATCH /categories/:id/attributes…` | — | — | ✅ |
| `GET /area` (legacy default area), `GET /areas/resolve` | ✅ | ✅ | ✅ |
| `GET /areas`: LIVE areas for everyone; staff tokens also get COLLECTING ones | ✅ (LIVE) | ✅ | ✅ |
| `GET /areas/:id/coverage`, `POST /areas`, `PATCH /areas/:id` | — | — | ✅ |
| `GET /places/:id/changes`, `GET /changes`, `POST /changes/:id/revert`, `POST /changes/:id/ack` | — | — | ✅ |
| `POST /health/sentry-test` (deliberate 500 for the Sentry check) | — | — | ✅ |
| `POST /usage/events` (120/min per IP), `POST /usage/searches` (120/min per IP): public, throttled, 204; staff and owners store nothing | ✅ | ✅ (not stored) | ✅ (not stored) |
| `GET /usage/summary` (`usage.view`, admin app) | — | — | ✅ |
| `GET /platform/plan` (`usage.view`), `POST /platform/plan`, `PATCH`/`DELETE /platform/plan/:id` (`plan.manage`), admin app | — | — | ✅ |
| `POST /auth/login/mfa`, `/auth/login/mfa/setup`, `/auth/login/mfa/enable` (challenge token; throttled) | ✅ | ✅ | ✅ |
| `GET /auth/mfa`, `POST /auth/mfa/setup`, `/enable`, `/backup-codes`, `/disable` (own account) | — | — | ✅ |

Owner, claim and business endpoints (`PLACE_OWNER` = the app's business
account role; "own" means an active membership of the place's business
that may edit that branch):

| Endpoint | Public | Staff | `PLACE_OWNER` |
| :--- | :---: | :---: | :---: |
| `POST /auth/owner/login`, `POST /auth/owner/claim`, `POST /auth/invite/accept` (throttled) | ✅ | ✅ | ✅ |
| `POST /places/:id/claim-code` | — | ✅ | — |
| `GET /owner/places`, `GET/PATCH /owner/places/:id` | — | — | own |
| `PUT /owner/places/:id/hours`, `/status` | — | — | own |
| `PUT /owner/places/:id/doctors/:doctorId` (existing practice) | — | — | own |
| `POST /uploads/presign` | — | ✅ | ✅ |
| `GET /me/businesses` | — | — | own memberships |
| `GET /businesses/:id` | — | — | any member |
| `PATCH /businesses/:id`, `GET /businesses/:id/members`, `PATCH /businesses/:id/members/:membershipId`, `POST /businesses/:id/invites` | — | — | Owner, Admin |
| `DELETE /businesses/:id/members/:membershipId` | — | — | Owner, Admin (not the Owner); any member for themselves (not the Owner) |

P2 endpoints (permission in the second column; `app` = any signed-in
`USER` or `PLACE_OWNER`, never staff; "flag" = 404 unless `ONLINE_CLAIMS=on`;
"admin app" = ADMIN with an `aud: admin` token, so `ADMIN_AUDIENCE_ONLY`):

| Endpoint | Permission | Who | Flag |
| :--- | :--- | :--- | :---: |
| `POST /auth/owner/signup` (throttled 5 per 10 min) | none | public | yes |
| `POST /claims/evidence`, `POST /claims`, `GET /claims/mine`, `POST /claims/:id/withdraw`, `POST /claims/:id/answer` | `claims.submit` | app | yes |
| `GET /businesses/duplicates`, `POST /businesses`, `POST /businesses/:id/submit` | `business.create_draft` | app | yes |
| `POST /businesses/:id/hide`, `/unhide`, `/archive`, `PATCH /businesses/:id/branches/:placeId/status` | `business.access`, then business permission `business.hide` / `business.archive` / branch edit | Owner (archive and hide); branch status per role | — |
| `POST /businesses/:id/transfer`, `.../:transferId/cancel`, `.../:transferId/object` | `business.access`, then business permission `ownership.transfer` | Owner only | — |
| `GET /me/transfers`, `POST /me/transfers/:id/accept`, `/object` | `transfers.respond` | app (recipient or Owner of that transfer) | — |
| `GET /platform/businesses/:id` | `owners.manage` | admin app | — |
| `POST /platform/businesses/:id/suspend`, `/lift`, `/hide`, `/unhide`, `PATCH .../branches/:placeId/status` | `business.suspend` | admin app | — |
| `POST /platform/businesses/:id/archive`, `/restore` | `business.archive` | admin app | — |
| `GET /platform/claims`, `/counts`, `/:id`, `/:id/evidence`; `POST /platform/claims/:id/start-review`, `/more-info`, `/phone-check`, `/approve`, `/reject` | `claims.review` | admin app | no |
| `GET /platform/transfers`, `/:id`; `POST /platform/transfers`, `/:id/decide`, `/:id/cancel` | `transfers.decide` | admin app | — |
| `GET /health` (now also returns `onlineClaims` and `riders`) | none | public | — |

**Rider routes (P7.0.2).** Behind the `RIDERS` flag: while it is not
exactly `on` (default off), every `/rider/*` route answers 404, before
authentication and the throttler. Session kind `rider`, `aud: delivery`,
refresh supported; only the rider's own sessions, never an app token.

| Endpoint | Guards | Who |
| :--- | :--- | :--- |
| `POST /rider/auth/login` (throttled 10/min per IP, same as owner login) | flag, throttler | phone + password of an `ACTIVE` rider |
| `POST /rider/auth/password` (throttled) | flag, JWT, `RiderGuard` | the rider, with `delivery` token; works while `mustChangePassword` |

- **Login answers one 401 `Invalid credentials`** for an unknown phone, a
  wrong password, an account with no rider profile, a `PENDING` rider and a
  `SUSPENDED` rider, and compares the password first (`DUMMY_HASH`), so it
  neither says nor times whether a rider exists or is suspended. (Owner
  login's 403 "Not an owner account" is not copied: it tells a caller with a
  valid password what the account is.) The response adds `mustChangePassword`.
- **`RiderGuard` on every rider route:** an `aud: delivery` token with a
  session (else 401), and an `ACTIVE` `RiderProfile` read on every call
  (suspended, pending or removed: 401 `Session ended`, the same as a revoked
  session). Suspension (`RidersService.suspend`) also revokes all of the
  user's sessions and writes `rider.suspended` to the audit log; refresh of
  a rider session needs an `ACTIVE` profile too.
- **Password-change gate:** while `mustChangePassword` is set, every rider
  route except `POST /rider/auth/password` answers **403**
  `PASSWORD_CHANGE_REQUIRED`. New rider routes get it automatically from
  `RiderGuard`; only a route marked `@AllowMustChangePassword()` skips it.
  The change needs the current password, a new one of 8 to 72 characters
  that differs, writes `rider.password_changed` to the audit log, and ends
  the rider's other sessions.
- A rider account has no staff role; a `delivery` token reaches nothing
  outside `/rider/*` (except `POST /auth/logout`, `/auth/logout-all` and
  `/auth/refresh`, which any session may use).

**Rider routes (P7.0.3).** Same guards: flag (404 while off), then
`JwtAuthGuard`, then `RiderGuard`, so a non-`delivery` token is 401, a
suspended rider 401, and `mustChangePassword` 403 on all but `GET /rider/me`
(marked `@AllowMustChangePassword()` so the app can show the change-password
screen).

| Endpoint | Notes |
| :--- | :--- |
| `GET /rider/me` | profile; works while the password must change |
| `PUT /rider/me/availability` | `{ available }`; allowed with an active task (the task stays assigned) |
| `GET /rider/tasks/active` | the rider's one active task or `null` |
| `GET /rider/tasks/:id` | own task only, with history |
| `GET /rider/history` | own finished tasks, `page`/`pageSize` (max 50) |
| `POST /rider/tasks/:id/events` (throttled 30/min per IP) | status event, below |

- **Ownership:** every task query filters on the caller's `RiderProfile.id`;
  another rider's task and an unknown id are both 404, so ids can't be probed.
- **Status events** follow delivery-platform §4 only: `ASSIGNED→AT_PICKUP→
  PICKED_UP→AT_DROPOFF→DELIVERED`, and `FAILED` (reason required) only from
  `AT_DROPOFF`. The update is optimistic (status and `version` must still
  match) and writes its `DeliveryStatusHistory` row in the same transaction.
  An event that doesn't fit, or loses a race, is stored `flagged`, never
  applied, and answered 409 with the current task.
- **Idempotency:** `@@unique([taskId, clientEventId])`. A repeat returns the
  first outcome (200, or the same 409); a concurrent duplicate loses on the
  unique violation and gets the winner's result. `clientEventId` is 8-64 of
  `[A-Za-z0-9_-]`; `deviceAt` must be ISO 8601, at most 5 minutes ahead of
  the server and 7 days old, else 400. The server clock is the history `at`.
- The rider API holds no customer data (no recipient name or phone, roadmap
  Q5), and no location.

**Admin rider and delivery routes (P7.0.4).** `riders.manage` and
`delivery.manage` are ADMIN only and in `ADMIN_AUDIENCE_ONLY` (an `app`,
`business` or `delivery` token is refused 401/403). Guards: flag (404 while
off), `JwtAuthGuard`, `PermissionGuard`. Under `/platform`, like the other
admin routes; the admin web hides the pages when `GET /health` says
`riders: false`.

| Endpoint | Notes |
| :--- | :--- |
| `GET /platform/riders` | `status`, `available`, `page`, `pageSize`; never returns a password hash |
| `POST /platform/riders` | `{ phone, displayName }`; generates the password; 409 `PHONE_IN_USE` for **any** existing account |
| `POST /platform/riders/:id/activate` | PENDING or SUSPENDED to ACTIVE; audited |
| `POST /platform/riders/:id/suspend` | `RidersService.suspend` (audited, revokes sessions) |
| `POST /platform/riders/:id/reset-password` | new one-time password, `mustChangePassword`, revokes sessions |
| `GET /platform/delivery/tasks`, `GET .../:id` | filters `status`, `riderId`, `from`, `to`; detail has the full history, flagged rows included |
| `POST /platform/delivery/tasks` | `{ pickupPlaceId, dropoffLabel, dropoffLat, dropoffLng }`; no recipient data; starts SEARCHING_RIDER |
| `POST .../:id/assign` | `{ riderId }`; manual, no offers |
| `POST .../:id/cancel` | `{ reason }` always required |
| `POST .../:id/returned` | FAILED to RETURNED |

- **One-time password:** 12 characters from a CSPRNG, returned once in the
  response (`Cache-Control: no-store`), stored only as a bcrypt hash, and
  never in an audit row, a log or a history row. A lost one is replaced by a
  reset, never read back. The rider must change it at the first sign-in.
- **Existing accounts:** creating a rider on a phone that already has any
  account (staff, owner or plain user) is refused with 409. A person's own
  password is never replaced and a staff or owner account never gains a
  delivery profile. A new rider is created ACTIVE: the admin creating them
  is the vetting step, and the password works at once.
- **Assignment** needs an ACTIVE, available rider with no active task
  (P7.0 allows one); the rider row is locked in the transaction so two
  assignments cannot both pass the check. A task is assignable only from
  SEARCHING_RIDER; admin-created tasks start there.
- **Every transition** is one transaction: optimistic update (status and
  `version`), a `DeliveryStatusHistory` row with `actorKind ADMIN`, and an
  `AuditEvent`. A stale update is 409 `TASK_CHANGED`. Cancel works from any
  unfinished status; after PICKED_UP only an admin can cancel (the rider API
  has no cancel) and the reason is mandatory.
- Audit actions: `rider.created`, `rider.activated`, `rider.suspended`,
  `rider.password_reset`, `delivery_task.created`, `.assigned`, `.cancelled`,
  `.returned`.

`business.review` exists in the map but no route uses it yet; it is held
for a Verification Officer role (D2). Staff never hold `claims.submit`,
`business.create_draft` or `transfers.respond`.

`DATA_ENTRY` is a least-privilege role for helpers entering places: it can
add and edit places but never delete them or see users. Widening it is a
security-policy change.

**Areas (M1.3):** a COLLECTING area is invisible to the public. Public
browse, nearby, doctors and area lists only cover LIVE areas, and asking
for a COLLECTING area by slug answers 404; staff tokens see every area.
Area status changes are logged.

**Change log (M1.4):** history, the review list, revert and acknowledge
are ADMIN only (the planned REVIEWER role doesn't exist yet). Every place
write path records its changes in the same transaction; actor and source
come from the token, never the body. Owner phone/WhatsApp changes go live
at once and wait in the review list (ADR-022).

**Place attributes (M1.2):** `attributes` on `POST/PATCH /places` are
checked server-side against the category's *active* definitions (unknown
or inactive keys rejected; BOOL boolean; CHOICE / MULTI_CHOICE only their
options; NUMBER 0–1e6; TEXT ≤ 200). Never trust the admin form or the app
to have done it. Legacy type-specific columns sent by installed apps are
mapped onto attributes, never written straight to the columns.

## Usage analytics (ADR-018, ADR-049)

- **Stored.** Events (app opened, place viewed, call, WhatsApp,
  directions): kind, the phone's random install ID, the place, its area and
  server time. Searches: normalized words (digit runs of 6 or more removed,
  60 characters at most), result count, area and the Cairo **date only**.
  Never a position, IP, name or phone.
- **Searches can't be matched to a phone.** `POST /usage/searches` has no
  install ID (the DTO doesn't declare one and the global pipe strips extra
  fields), keeps no time of day, and its id is a random uuid v4 (not cuid or
  a serial, which reveal order).
- **Never logged.** Install IDs, search text and IPs are not written to
  logs or Sentry: the service logs a failed write by error class and code
  only, request bodies are not collected, and `scrubEvent()` filters any
  `installId`/`install_id`, `query` or `words` key.
- **Retention.** Raw events and search words: 90 days (whole Cairo days),
  deleted by `usage-retention` only for days `usage-rollup` has finished. The
  daily totals (no install ID, no words) are kept.
- **Not counted.** Requests with a staff or `PLACE_OWNER` token; they answer
  204 and store nothing.
- **Admin read.** `GET /usage/summary` never returns an install ID, lists a
  search term only when 3 or more searches used it, caps the range at 366
  days, and flags unique-install counts that cover only part of the range.
- **Open.** The public rate limits (120 requests a minute per IP, for both
  write routes) are per IP, and phones on one carrier share an IP, so they
  are loose on purpose; abuse beyond that is not handled yet.

## Version gate and error reports

- **Version gate (M1.1):** the per-app `MIN_APP_JS_BUILD_*` minimum refuses
  outdated app builds with 426. It must never block `/health` or requests without
  `X-App-Version` (web, admin). Raising it is a release decision
  (`docs/ai/release-policy.md`).
- **Error reports (M1.5):** Sentry runs in the API, admin and website
  only with a DSN. Every event goes through `@hawaleak/utils`
  `scrubEvent()`:
  - values under sensitive keys are filtered: passwords, codes, tokens,
    authorization, cookies, phone/WhatsApp, usage install IDs and search
    words;
  - phone numbers in any text become `[phone]`, and `key=value` secrets
    in text are filtered;
  - `user` keeps only its id.

  `dataCollection` turns off user info, cookies, request bodies, DB
  values and stack-frame variables. Only unexpected errors are reported.
  Change scrubbing in `packages/utils/src/scrub.ts` (with its tests),
  never per app.

## Database access

- **Development/local always uses the dev `DATABASE_URL` configured in
  `apps/api/.env` — never point local dev at the production database.**
  Before running any migration that will touch a real database, confirm
  which instance `DATABASE_URL` actually resolves to — don't assume from
  the variable name alone.
- Never edit the database directly — always go through migrations
  (`prisma migrate dev` locally, `prisma migrate deploy` in prod via the
  CD pipeline).
- If you ever discover migration history that doesn't match the live
  database state (a stuck `_prisma_migrations` record), do not run
  `prisma migrate reset` to "fix" it — that drops all data. Repair history
  with `prisma migrate resolve --applied` after confirming the live schema
  is actually correct.
- Secrets (`JWT_SECRET`, DB passwords, Mapbox token) stay server-side or in
  env files that are gitignored. Never commit them.

## Location evidence and review (BL2a, ADR-053)

- `location.review` and `corrections.review` are ADMIN only and in
  `ADMIN_AUDIENCE_ONLY` (an `app` token, or DATA_ENTRY / PLACE_OWNER / USER,
  is refused 401/403). `LocationService` also checks `location.review` on
  every decision, so no caller can reach accept, reject, dispute or resolve
  without it. Owners and collectors only submit evidence.
- Who may submit which kind of evidence is one table
  (`location/location-rules.ts`); a forbidden combination is 403.
- Evidence is append-only: only status and review columns change, there is no
  delete route, and a decision is one transaction that locks the target row.
  A stale evidence row (the pin moved after it was sent) is 409
  `STALE_EVIDENCE`; a second decision on a decided row is 409
  `EVIDENCE_ALREADY_DECIDED`.
- Evidence, its photo key, reviewer ids and `locationVersion` are never in a
  public response. Photos sit in the private evidence bucket and are only read
  through a short signed URL (each view is audited).
