# Security Policy

Read this for anything touching auth, permissions, PII, crowd-report
verification, the admin module, or direct database access.

## Authentication

- Passport JWT strategy (`AuthGuard('jwt')`) for authenticated routes,
  `RolesGuard` + `@Roles(UserRole.X)` for role checks. Access token only
  (no refresh token) — payload `{ sub: userId, role, email }`.
- `POST /auth/login` currently admits **staff only** (`ADMIN`,
  `DATA_ENTRY`) and returns 403 for `USER`/`PLACE_OWNER`; mobile and
  owner login are not built yet. There is no public sign-up: the first
  `ADMIN` comes from `prisma db seed` (`SEED_ADMIN_EMAIL` /
  `SEED_ADMIN_PASSWORD`), and further staff accounts are created by an
  admin via `POST /users/staff`. Passwords are bcrypt-hashed; user queries
  select explicit fields and never return `password`.
- **Where tokens live:**
  - Mobile: memory plus the OS secure store (`expo-secure-store`: iOS
    Keychain / Android Keystore), so staff stay signed in out in the field.
    **Never AsyncStorage.**
  - Web: the encrypted NextAuth session.
  - Never `localStorage` or `sessionStorage`.
  - Never expose `DATABASE_URL`, `JWT_SECRET` or R2 keys to any client
    bundle.
- **Staff field tool** (mobile `app/staff/*`): ADMIN / DATA_ENTRY only,
  enforced by the API. The UI guard is UX. Collection metadata
  (`source`, `collectedAt`, `collectedBy`) is set by the server from the
  token, never accepted from the request body. `POST /uploads/presign` is
  staff-only, accepts images only (jpeg/png/webp), and its URLs expire in
  5 minutes.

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

## Admin & dashboard modules

Anything touching `apps/web/admin` or admin-only API endpoints is a
security-sensitive change, not a routine feature change — flag it
explicitly and be conservative about scope. Dashboard routes must re-check
`UserRole.PLACE_OWNER` server-side; sidebar hiding is UX, not authz.

Staff role matrix — enforced by the API's `RolesGuard`, mirrored (not
replaced) by the admin UI:

| Endpoint | Public | `DATA_ENTRY` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| `GET /places`, `/places/:id`, `/places/reels`, like/save | ✅ | ✅ | ✅ |
| `GET /places/stats`, `POST /places`, `PATCH /places/:id` | — | ✅ | ✅ |
| `DELETE /places/:id` | — | — | ✅ |
| `GET /users`, `POST /users/staff` | — | — | ✅ |

`DATA_ENTRY` is a least-privilege role for helpers entering places: it can
add and edit places but never delete them or see users. Widening it is a
security-policy change.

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
