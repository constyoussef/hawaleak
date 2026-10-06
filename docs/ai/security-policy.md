# Security Policy

Read this for anything touching auth, permissions, PII, crowd-report
verification, the admin module, or direct database access.

## Authentication

- Passport JWT strategy (`AuthGuard('jwt')`) for authenticated routes,
  `RolesGuard` + `@Roles(UserRole.X)` for role checks. Access token only
  (no refresh token) — payload `{ sub: userId, role, email }`.
- **Tokens stay in memory** — Zustand on mobile, session on web. Never
  `localStorage` or `sessionStorage`. Never expose `DATABASE_URL` or
  `JWT_SECRET` to any client bundle.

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
