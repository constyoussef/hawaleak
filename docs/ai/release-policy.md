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
  (`pg_dump` of Neon via the `postgres-backup` sidecar; see
  `deploy/vps/RUNBOOK.md` § Backups), applies `prisma migrate deploy`,
  then restarts the stack. Required secrets: `SSH_HOST`, `SSH_USER`,
  `SSH_KEY`, `SSH_PORT`, `TARGET_DIR`, plus the GitHub `production`
  environment.

## Staging (free tier, Faqous pilot)

> **Status (checked 2026-12-15): set up, not running.** The Neon project
> `hawaleak-staging` exists (Postgres 18; `postgis` and `pg_trgm`
> available) but is empty: no users, no places, and only the migrations up
> to `20261007021402_faqous_foundation`, applied once by hand when the
> project was created on 2026-10-07. No Render service answers at
> `hawaleak-api-staging.onrender.com`, and GitHub shows no Render deploys.
> The Render step was deferred (see `docs/product/plan-3-months-faqous.md`)
> and never done. **Merging into `dev` does not deploy or migrate
> anything** until the steps below are done. The table describes the
> intended setup.

Until there's revenue for the VPS:

| Piece | Where |
| :--- | :--- |
| API | Render free web service (`render.yaml`), the **same Docker image** as production, auto-deploying `dev` |
| Database | Neon free project `hawaleak-staging` (separate from the dev database) |
| Photos | Cloudflare R2 bucket |

- **Migrations run on container start** (`prisma migrate deploy && node
  dist/src/main`), because free instances have no pre-deploy step.
- **Cold starts:** a free instance sleeps after 15 min idle and takes about
  a minute to wake. The first request after a pause is slow; that's
  expected.
- **Real data only:** never run the demo seed here. Bootstrap the first
  admin with `prisma db seed`.
- **Bringing it up** (founder, Render dashboard; nobody else has access):
  1. Create the service from `render.yaml` (Blueprint), or check whether
     one exists under another name or is suspended.
  2. Set the `sync: false` secrets: `DATABASE_URL` (the `hawaleak-staging`
     Neon project, never the dev or production branch of the main
     project), `MFA_KEY`, and the `R2_*` keys.
  3. Deploy. The first start runs every pending migration, including the
     `postgis` extension (Business & Location track); check the deploy log
     for `All migrations have been successfully applied`.
  4. Bootstrap the first admin with `prisma db seed` against the staging
     `DATABASE_URL`, then check `GET /health`.
  5. Update the status note above.
- **Moving to the VPS later:** run the same image with docker compose,
  `pg_dump` from Neon then restore into the compose Postgres, and keep R2
  for photos.

## Demo data

- `pnpm --filter @hawaleak/api seed:demo` upserts 30 fictional places
  (`prisma/demo/places.json`, ids `demo-<type>-<n>`). It's re-runnable and
  never overwrites like/save/crowd counters on re-runs.
- `seed:demo --remove` deletes every demo place and its related rows.
- `seed:demo:faqous` seeds only the fictional Faqous test set (`prisma/demo/faqous.json`, in-area places with structured hours); dev only, always refuses production, removed by `seed:demo --remove`.
- **Production:** refuses unless `SEED_DEMO_ALLOW_PRODUCTION=true`, and
  then seeds zero likes/saves, crowd LOW and `entryStatus NEEDS_REVIEW`.
  No invented popularity reaches real users.
- **The Faqous pilot uses real data only:** don't run the demo seed in its
  environment.

## Database migrations

- Schema changes go through `pnpm --filter @hawaleak/api prisma migrate
  dev --name <description>` locally — never direct DB edits. The migration
  files are committed with the code that needs them.
- Destructive or heavy migrations deserve their own PR and a heads-up in
  the PR's "Release notes" section (see `.github/pull_request_template.md`).
- **Migration baseline (one-time, per existing database).** The schema was
  managed with `db push` before migrations existed, so
  `prisma/migrations/0_init` describes tables that already exist on any
  pre-existing database. Before the first `prisma migrate deploy` on such a
  database (production included), mark it applied — otherwise deploy tries
  to recreate existing tables and fails:
  `pnpm --filter @hawaleak/api prisma migrate resolve --applied 0_init`.
  First confirm the live schema really matches `0_init`: e.g. run
  `prisma migrate deploy` into a throwaway Postgres stopped after
  `0_init`, then `prisma migrate diff` it against the live database — the
  diff must be empty. A brand-new empty database needs no resolve. The dev Neon
  database was baselined on 2026-10-07.

## Mobile releases (EAS)

- `apps/mobile` builds via EAS (`eas.json`). Treat version bumps
  deliberately: update `app.config.ts`'s `APP_VERSION` (used for both
  `version` and `runtimeVersion` — not `package.json`'s) when a change
  warrants a user-facing or native runtime version change.
- **OTA updates (EAS Update):** Publish JS/asset-only production updates via:
  - `pnpm --filter @hawaleak/mobile ota:production -- --message "..."`
  - The Business and Delivery apps have the same script and
    `ota-builds.json` (`pnpm --filter @hawaleak/mobile-business ota:production`,
    `pnpm --filter @hawaleak/mobile-delivery ota:production`). Each bumps its
    own `JS_BUILD`; the baseline in `ota-builds.json` is the build already in
    the stores. They additionally build `auth-core` and `api-client` first.
  - Add `--dry-run` to export locally and verify the bundle contains
    `https://api.hawaleak.com` with no `localhost:4700` leak before publishing.
  - `apps/mobile/scripts/ota-publish.mjs` builds `@hawaleak/types` first,
    sets `EXPO_NO_DOTENV=1` to neutralize local `.env` overrides, and
    injects `EXPO_PUBLIC_API_URL=https://api.hawaleak.com`.
  - **Bump `JS_BUILD`** (`apps/mobile/src/lib/appVersion.ts`) by one in
    the PR that ships an OTA. The script refuses a build that isn't higher
    than the one recorded for the channel in `apps/mobile/ota-builds.json`,
    and records the new value after publishing: commit that file.
- **Minimum-version gate (ADR-034):** the API answers 426
  `UPDATE_REQUIRED` to apps whose `JS_BUILD` is below their app's minimum
  (`apps/api/.env`, unset/0 = off; restart the API to apply). The minimum
  is per app, chosen by the `X-Client-App` header: `MIN_APP_JS_BUILD_BUSINESS`,
  `MIN_APP_JS_BUILD_DELIVERY`, and `MIN_APP_JS_BUILD_CONSUMER` for everything
  else. The old `MIN_APP_JS_BUILD` is the consumer minimum when `_CONSUMER`
  is unset and never applies to Business or Delivery. Raise it only
  after the build that fixes the problem is published and `ota-builds.json`
  shows it; to undo, set it back to 0. Requests without `X-App-Version`
  (builds from before the gate, admin, website) and `/health` always pass,
  so the gate can only reach builds that already have the update screen.
- **When a native rebuild is required:** Because `apps/mobile/ios/` and
  `apps/mobile/android/` are committed, changes to native dependencies,
  permissions, or native config cannot ship over OTA. Bump `APP_VERSION`
  in `app.config.ts` along with the native version (`CFBundleShortVersionString`
  / `versionName`) and `EXUpdatesRuntimeVersion` (`Expo.plist`) /
  `EXPO_RUNTIME_VERSION` (`AndroidManifest.xml`), then run a new
  `eas build`.
- **Native changes waiting for the next build:**
  - The splash screen of all three apps (own logo on its night canvas; Consumer also changed in the committed `ios/` and `android/` folders).
  - Multi-language P2 (ADR-061): Consumer `AppDelegate.swift` / `MainApplication.kt` stop forcing RTL unconditionally (first launch only when `RCTI18nUtil_forceRTL` is unset), `Info.plist` / `project.pbxproj` / `app.config.ts` declare `CFBundleLocalizations: ['ar', 'en']`, and Business / Delivery `app.config.ts` add `@hawaleak/i18n/expo-rtl-plugin` + `['ar', 'en']`. Bump `APP_VERSION` / `runtimeVersion` when cutting that native build; remove these lines once it is out.
