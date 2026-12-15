# Testing Policy

Read this when a task changes behavior, adds validation, or needs test
coverage.

## Version pin

Both `apps/api` and `apps/mobile` must stay on `jest@^29.7.0` and
`@types/jest@^29.5.14`. `ts-jest` v29 and `jest-expo` both require Jest
v29 — do not upgrade to Jest v30.

## Backend (`apps/api`)

- Jest v29 + `ts-jest`, config in `package.json` (`test` script: `jest`).
  CI runs it with `--passWithNoTests` until real specs exist, but a change
  to business logic should come with a spec, not lean on that flag.
- Every constructor-injected dependency in a service/controller under test
  needs an explicit mock provider in `Test.createTestingModule`:
  `{ provide: SomeService, useValue: { methodUsed: jest.fn() } }`. Mock
  `PrismaService` methods directly and assert on what they were called
  with.
- DTO validation tests use `class-validator`'s `validate()` directly
  against a `plainToInstance`-built instance — assert that a conditional
  field's errors are present/absent depending on a sibling field's value,
  not just "does validation pass".
- Crowd-report verification logic (geofence distance checks, rate limits,
  point awards) is the highest-value test target in this repo — it guards
  real points economics. Cover it before anything cosmetic.

### Integration test on a real Postgres (usage analytics)

`apps/api/src/modules/usage/usage.integration.spec.ts` runs the usage
services and jobs against a real database, because mocks can't prove raw SQL,
Cairo-midnight day maths (also with the Postgres session `TimeZone` set to
`Africa/Cairo`), `groupBy` with `having`, or `ON DELETE SET NULL`.

- **Skipped by default.** Without `TEST_DATABASE_URL` the suite is skipped and
  opens no connection, so `pnpm --filter @hawaleak/api test` needs no
  database. It never reads `DATABASE_URL` or `.env`.
- **Refuses anything but a local throwaway database.** Host must be
  `localhost` or `127.0.0.1`, no `?host=` override, a database name
  containing `test`, and not equal to `DATABASE_URL`. It wipes the usage
  tables and creates (then deletes) its own area, category, business and
  places. Never point it at a shared or real database.
- **CI.** The `test-api` job starts a `postgis/postgis:18-3.6-alpine` service
  (Postgres 18 like production on Neon, with PostGIS for ADR-050), runs
  `prisma migrate deploy` on the empty database, a
  `prisma migrate diff` drift check, then the spec with
  `REQUIRE_INTEGRATION_DB=1` (a missing URL fails instead of skipping).
- **Locally**, against a throwaway container:
  ```bash
  docker run -d --name hawaleak-test-pg -p 5433:5432 \
    -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=hawaleak_test \
    postgis/postgis:18-3.6-alpine
  export TEST_DATABASE_URL=postgresql://test:test@localhost:5433/hawaleak_test
  DATABASE_URL=$TEST_DATABASE_URL pnpm --filter @hawaleak/api exec prisma migrate deploy
  pnpm --filter @hawaleak/api exec jest usage.integration
  docker rm -f hawaleak-test-pg
  ```
  Set `DATABASE_URL` inline for the `migrate deploy` line only, never in
  `.env`.

## Mobile (`apps/mobile`)

- Jest v29 + `jest-expo` (preset configured in `apps/mobile/jest.config.js`
  with the Expo `transformIgnorePatterns` allowlist).
- When component tests are introduced, add `@testing-library/react-native`
  and follow the established Expo mocking patterns: mock
  `react-native-safe-area-context`'s `useSafeAreaInsets` and
  `@react-navigation`/`expo-router` hooks in specs that render screens, and
  `await render(...)` (this React Native Testing Library generation returns
  a Promise).
- Pure-function helpers (payload mappers, formatters) get their own focused
  spec file even when the component that uses them also has coverage.
- Not every thin `useQuery` wrapper hook needs a dedicated test — match
  existing precedent rather than inventing a one-off pattern.

## The bigger rule: verify empirically

A green test suite and a clean `tsc --noEmit` are necessary but not
sufficient for anything integration-shaped — a new API endpoint, a DB
migration, a geofence check. Prefer:

- curl-testing a running local server over trusting a mocked unit test
  alone for a new endpoint's actual behavior,
- inspecting the real built artifact over trusting that a config change
  "should" have worked,
- reproducing a UI bug live (simulator/device) before claiming a fix
  worked, when that's possible in your environment.

If you genuinely cannot verify something live, say so plainly in your
summary instead of claiming success. Explicitly flagging "not verified
on-device, please confirm" is the right instinct, not a failure.
