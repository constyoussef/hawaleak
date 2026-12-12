# P4.1: Hawaleak Business, basic operations (detailed plan)

Status: **approved 2026-12-12** by the founder, with the defaults as written. Each
numbered part is its own PR into `dev`.

Progress (2026-12-12): P4.1.1 to P4.1.5 are merged on `dev`. P4.1.6 has its
repo part done; the founder steps are pending (see P4.1.6).

Roadmap entry: [P4 Business app](./mobile-ecosystem-roadmap.md#p4-business-app).
It builds on the [P4.0 scaffold](./p4-0-app-scaffolds.md), which is merged.

Decisions it builds on:

- [ADR-036](../decisions/ADR-036.md): a separate Business app, grown from
  owner mode.
- [ADR-038](../decisions/ADR-038.md): businesses, memberships and roles.
- [ADR-045](../decisions/ADR-045.md): sessions with one audience per app.
- [ADR-047](../decisions/ADR-047.md): no shared screens. Screens are ported
  by copying; shared logic lives in `@hawaleak/api-client` and
  `@hawaleak/auth-core`.
- [ADR-034](../decisions/ADR-034.md): additive API changes only.

## Why this scope

Almost everything an owner needs already has a tested API, built on the P1
membership model (`BusinessAccess`, a 404 for any business that isn't
yours). The consumer app's owner mode already uses most of it. P4.1 brings
that into the Business app and adds the team screens. The catalog
(prices, offers) needs P3, which hasn't started, so it waits.

## Decisions (founder, 2026-12-12)

| # | Question | Decision |
| :--- | :--- | :--- |
| D1 | Scope | Owner mode + team: sign-in, business switcher, branch hub, team, business profile. No catalog |
| D2 | Token audience | Add a `business` audience now (additive) |
| D3 | Timing | Build now, during the beta; API changes additive only |

Defaults the plan takes unless the founder changes them:

- **Owner mode stays in the consumer app.** It stays unchanged until the
  Business app is on the App Store. The migration banner and removal are a
  later part (roadmap §6).
- **Claims and add-business drafts stay in the consumer app.** They are
  how a new owner arrives.
- **Ownership transfers are not built in the app yet.** The API exists,
  but transfers are rare; the admin can help meanwhile.

## What exists (API, verified 2026-12-12)

| Need | Route | Gate |
| :--- | :--- | :--- |
| Sign in | `POST /auth/owner/login` (phone + password), `POST /auth/refresh`, `POST /auth/logout` | throttled; 15-min access + rotating refresh with `X-Client-Supports: refresh` |
| My businesses | `GET /me/businesses`, `GET /businesses/:id`, `PATCH /businesses/:id` | `business.access` + membership |
| Branches I can edit | `GET /owner/places`, `GET /owner/places/:id` | `owner.places` + `branch.edit` |
| Branch edits | `PATCH /owner/places/:id` (phone, WhatsApp, photos, menu URL, offerings, delivery), `PUT …/hours`, `PUT …/status` (override ≤ 24 h), `PUT …/doctors/:doctorId` (fee, booking) | same |
| Photos | `POST /uploads/presign` | `uploads.presign` |
| Team | `GET /businesses/:id/members`, `PATCH …/members/:mid` (role, versioned), `DELETE …/members/:mid`, `POST /businesses/:id/invites` | Owner/Admin per role table |
| Visibility | `POST /businesses/:id/hide`, `/unhide`, `/archive` | Owner only |
| Branch status | `PATCH /businesses/:id/branches/:placeId/status` | `branch.edit` |

**Not there** (stays out of P4.1): adding a branch, the catalog, offers,
capabilities, business insights.

## Parts

### P4.1.1 API: the `business` audience (done, #118)

- **What changes:**
  - `auth/client-context.ts` accepts `X-Client-App: business` and returns
    `aud: business`.
  - `jwt-payload` and `sessions` record that audience.
  - Permissions are the same as an `app` owner token today.
  - `admin`-only permissions still refuse it, with a 401.
- **Unchanged:** the consumer app sends no header, so it keeps `app`.
- **Tests:**
  - `route-access.spec.ts` gains a `business` audience column.
  - Sign-in with each audience.
  - A refresh keeps the audience.
  - An `aud: business` token on `ADMIN_AUDIENCE_ONLY` routes gets a 401.
- **Docs:** `security-policy.md` and `identity-access.md` move `business`
  from PROPOSED to EXISTING.

### P4.1.2 App: real sign-in and session (done, #120)

- **Session plumbing:**
  - `@hawaleak/api-client` with `X-Client-App: business`, refresh support
    and the 426 update gate.
  - `@hawaleak/auth-core` with an `expo-secure-store` `TokenStore`.
  - `restore()` on launch.
- **Sign-in screen:** enable the existing phone + password form. Errors
  appear inline in Arabic. "نسيت كلمة السر؟" says to contact support on
  WhatsApp; no reset flow exists in the API.
- **Who can sign in:** only `PLACE_OWNER` / `USER` accounts with at least
  one membership. With none, the app explains that and points to the
  consumer app's "أنا صاحب مكان" (I'm a place owner) to claim or add a
  business.
- **Remove** the dev-only `useDevSession` switch.

### P4.1.3 App: business switcher and home (done, #122)

- **Switcher:**
  - Lists `GET /me/businesses`.
  - The current business is stored on the device.
  - The header pill switches between businesses.
  - With a single business it shows the name, without a menu.
- **Home:** the business name and role, then its branches (`GET
  /owner/places` filtered to the business). Each branch shows:
  - open/closed now (`openStatus`, never invented);
  - the override, if one is active.
- **Verify in P4.1.3:** whether `/owner/places` returns `businessId`. If
  not, add it as an additive field in the same PR.

### P4.1.4 App: branch hub (done, #123)

These are ports (copies) of the consumer owner screens to the Business
app's primitives:
- **Open/closed override:** one-tap durations, like owner mode.
- **Weekly hours:** with exceptions where the API has them.
- **Contact:** phone and WhatsApp.
- **Photos:** cover and gallery, uploaded through presigned uploads.
- **Details:** offerings, delivery yes/no, menu link.
- **Doctors** (clinics only): fee and booking per practice.

Behaviour matches owner mode exactly, and so do the API calls. Tests cover
each form's validation and payload.

### P4.1.5 App: team and business profile (done, #126)

- **Members:**
  - The list masks phones the way the API does.
  - Roles are in Arabic.
  - A branch-limited member shows their branches.
- **Invite:** choose a role and, optionally, branches. The API returns a
  one-time code, which the owner shares through the share sheet or
  WhatsApp. The invitee joins with `POST /auth/invite/accept` from the
  Business app's sign-in ("عندي كود دعوة", I have an invite code).
- **Change role and remove:** with confirmation. A stale version shows "the
  list changed, refresh". Members can leave a business themselves.
- **Business profile:** edit, hide/unhide and archive (Owner only), each
  behind a clear confirmation. Archive is explained as hard to undo.
- **Role gating:** the UI hides what the role can't do. The API still
  enforces it (404/403), and the UI never relies on hiding alone.

### P4.1.6 Release (internal TestFlight) (repo part done, founder steps pending)

Done in the repo (2026-12-12):
- `apps/mobile-business/eas.json`: `preview` and `production` set
  `EXPO_PUBLIC_API_URL` to `https://api.hawaleak.com`.
- `eas-build-post-install` builds every workspace package the app imports
  (`types`, `tokens`, `auth-core`, `api-client`).
- CLAUDE.md / AGENTS.md have the Business app commands.
- The roadmap has the P4 status note.

Pending, founder actions:
- Real icon and splash for the Business app (or a simple wordmark version).
- EAS build, then send to the internal TestFlight group. Owners are added
  as testers only with the founder's OK.
- Run the two acceptance cases below on the TestFlight build.

Open items for the founder:
- **Support WhatsApp number:** the forgot-password screen shows no number
  to contact. Give one and it goes in the app.
- **VIEWER members see no branches:** `/owner/places` filters by
  `branch.edit`, so a VIEWER gets an empty list. Decide whether VIEWER
  should see branches read-only (an API change) or stay as is.

## Acceptance

- Two cases work from the TestFlight build against production:
  - An owner with two businesses switches between them, sets one branch
    "closed for 2 hours", edits hours, and invites a branch-limited
    manager.
  - That manager signs in and sees only their branch.
- A member of business A gets 404 for every business-B route. Existing
  tests prove this, and the new audience tests extend them.
- The consumer app and its owner mode behave exactly as before. Their
  tests are unchanged and pass.

## Not in P4.1

- Catalog, offers, capabilities (P3).
- Adding a branch.
- Ownership transfer screens.
- Claims and drafts in the Business app.
- Removing owner mode from the consumer app.
- The migration banner.
- Business insights.
- Android/Play release.
- The web Business Dashboard (P5).

## Risks

| Risk | Mitigation |
| :--- | :--- |
| API change during the beta | Additive only; the consumer app sends no new header, so nothing changes for it; CI's route-access test covers every route |
| Two owner UIs drift (consumer owner mode and Business app) | Same API calls and payload tests; owner mode is frozen except for bug fixes until the move |
| Owners confused by two apps | No owner is invited to the Business app until the founder decides; TestFlight is internal |
| Invite codes shared to the wrong person | Codes are single-use and expire in 7 days (existing); the Owner can remove a member at once |

## Rollback

- **API:** the `business` audience can be refused again by reverting
  P4.1.1. Tokens already issued expire within 15 minutes.
- **App:** it's internal TestFlight, so stopping testing is enough.
