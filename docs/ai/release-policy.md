# Release Policy

Read this for anything release-, deploy-, or version-related — or any
change that's production-impacting more generally.

## Branching & merge gate

- `main` is production; `dev` is the integration branch. Feature work
  targets `dev`.
- `main` is never pushed to directly — a pre-push hook blocks it (both
  `.githooks/pre-push` and husky `.husky/pre-push`). Changes land only via
  a `dev` → `main` PR gated by required `.github/CODEOWNERS` review.
- CI (`.github/workflows/ci.yml`) runs on every push/PR to `main`/`dev`:
  web workspace builds, API tests + build (after Prisma Client generation),
  mobile tests, and a Docker Compose build validation. A red CI blocks the
  merge.

## Deploys

- The CD pipeline (`.github/workflows/cd.yml`) is `workflow_dispatch`-only
  — it does **not** run automatically on push to `main`. After a
  `dev` → `main` PR merges, someone with write access must manually trigger
  it from the Actions tab. This is a deliberate human checkpoint before
  production changes go live.
- A deploy pulls `main` on the server, rebuilds images, snapshots Postgres
  (via the `postgres-backup` sidecar), applies `prisma migrate deploy`,
  then restarts the stack. Required secrets: `SSH_HOST`, `SSH_USER`,
  `SSH_KEY`, `SSH_PORT`, `TARGET_DIR`, plus the GitHub `production`
  environment.

## Database migrations

- Schema changes go through `pnpm --filter @hawaleak/api prisma migrate
  dev --name <description>` locally — never direct DB edits. The migration
  files are committed with the code that needs them.
- Destructive or heavy migrations deserve their own PR and a heads-up in
  the PR's "Release notes" section (see `.github/pull_request_template.md`).

## Mobile releases (EAS)

- `apps/mobile` builds via EAS (`eas.json`). Treat version bumps
  deliberately: update `app.config.ts`'s `version` (the authoritative
  version for runtime/OTA compatibility — not `package.json`'s) when a
  change warrants a user-facing version change.
- If an OTA/EAS publish path is ever added, it must neutralize local `.env`
  overrides before bundling — a publish that leaks a
  `localhost` API URL to production is the classic failure mode.
