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
