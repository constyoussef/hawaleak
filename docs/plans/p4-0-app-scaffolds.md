# P4.0: Scaffolds for Hawaleak Business and Hawaleak Delivery (detailed plan)

Status: **proposed 2026-12-11**, waiting for the founder's review. Each
numbered part is its own PR into `dev`.

Roadmap entries: [P4 Business app](./mobile-ecosystem-roadmap.md#p4-business-app)
and [P8 Rider app](./mobile-ecosystem-roadmap.md#p8-rider-app). This plan
does **only the scaffold**: empty, runnable shells and two shared
packages. Every real feature stays in P4 and P8, in the roadmap's order.

Decisions it builds on:

- [ADR-036](../decisions/ADR-036.md): Hawaleak Business is a separate Expo
  app, `apps/mobile-business`.
- [ADR-042](../decisions/ADR-042.md): Hawaleak Delivery for riders,
  `apps/mobile-delivery`.
- [ADR-047](../decisions/ADR-047.md): independent apps; shared code only in
  small packages (`types`, `tokens`, `utils`, new `api-client`,
  `auth-core`); no shared screens or navigation.
- [ADR-034](../decisions/ADR-034.md): additive changes; installed Consumer
  apps keep working.

Design background: [mobile ecosystem](../architecture/mobile-ecosystem.md),
[ecosystem overview](../product/ecosystem-overview.md).

## Why now, and the exception it needs

The current plan is the [3-month Faqous plan](../product/plan-3-months-faqous.md),
whose sprint is the closed beta (Dec 17–30). The roadmap also puts P4 after
P3 (capabilities and catalog, not started) and the rider app after
ordering (P6) and dispatch (P7).

The founder approved (2026-12-11) building the scaffold **now, as an
exception**, on these terms:

- **Inert.** Nothing is built for a store, no EAS project is created,
  nothing is published.
- **The Consumer app and the API are not touched.** `git diff` of
  `apps/mobile/` and `apps/api/` is empty in every P4.0 PR, so the beta
  can't be affected.
- **No invented data.** Placeholder screens say "قريباً" (coming soon).
  They never show sample numbers, places or orders.
- P3, P4 and P6–P8 features still wait for the Week 13 review and their
  own plans.

## Decisions (founder, 2026-12-11)

| # | Question | Decision |
| :--- | :--- | :--- |
| D1 | When | Plan and scaffold now, inert, during the beta |
| D2 | Scope | Both shells; Business has the fuller placeholder navigation |
| D3 | Names and ids | The proposed ones (table below). **Bundle ids final:** the founder registered `com.hawaleak.business` and `com.hawaleak.rider` with Apple on 2026-12-11 (Google Play: not yet; the same ids are used as the Android package names). Store names and schemes: confirm before the first store build |
| D4 | Shared packages | New `@hawaleak/api-client` and `@hawaleak/auth-core`, used by the two new apps only; the Consumer app moves onto them after the beta |

| App | Path | Package | Bundle id | Scheme | Name (store / Arabic) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Business | `apps/mobile-business` | `@hawaleak/mobile-business` | `com.hawaleak.business` | `hawaleak-business` | Hawaleak Business / حواليك بيزنس |
| Delivery | `apps/mobile-delivery` | `@hawaleak/mobile-delivery` | `com.hawaleak.rider` | `hawaleak-delivery` | Hawaleak Delivery / حواليك دليفري |

## Parts

### P4.0.1 Shared packages: `api-client` and `auth-core`

- **`packages/api-client` (`@hawaleak/api-client`)**
  - Exports `createApiClient({ baseURL, appVersion, getAccessToken, refresh, onSessionOver, onUpdateRequired })`.
    It wraps axios, as the Consumer app does.
  - Sends `X-App-Version` and the bearer header.
  - On a 401 it refreshes once, then retries.
  - Maps the 426 `UPDATE_REQUIRED` answer.
  - Seeded from `apps/mobile/src/lib/api.ts`. The seed is **copied**; the
    Consumer file stays as it is.
- **`packages/auth-core` (`@hawaleak/auth-core`)**
  - `TokenStore` interface (get, set, clear). Each app supplies its own
    adapter, e.g. `expo-secure-store`.
  - `createRefresher`: one refresh in flight at a time. Copied from
    `apps/mobile/src/lib/refresh.ts`, with its tests.
  - A tiny session state machine: `signedOut`, `signedIn`, `expired`.
- **Rules (ADR-047):**
  - No React, no React Native and no Expo imports in either package.
  - Both depend only on `@hawaleak/types` (`axios` too, for `api-client`).
  - Build with `tsc` to `dist/`, like `@hawaleak/utils`. Jest v29 tests
    cover the refresher, retry-once, the 426 mapping and the header format.
- **Not in this part:** the per-app version header
  (`X-App-Version: <app>/<native>+<JS_BUILD>`) and the per-app minimums.
  The API doesn't read them yet; that is P4 proper.

### P4.0.2 `apps/mobile-business` shell

- **Stack:** Expo SDK 57 with the **same versions** as `apps/mobile`
  (expo, react, react-native, expo-router, zustand, TanStack Query,
  expo-secure-store, fonts). `src/` layout and expo-router.
- **Locale:** Arabic only, RTL forced the same way as the Consumer app.
- **Design:**
  - Mada theme values come from `@hawaleak/tokens` (`madaPalettes`).
  - The app keeps its own small `ThemeProvider` and its own primitives
    (`AppText`, `Surface`, `EmptyState`). ADR-047 says no shared screens.
  - Fonts: IBM Plex Sans Arabic + Alexandria.
- **Routes:**
  - `(auth)/sign-in`: phone + password form, laid out but **disabled**,
    with "قريباً". It makes **no API call**, because the API has no
    `business` audience yet (P4 proper).
  - `(app)/_layout`: header with a **business switcher placeholder**,
    plus tabs: الرئيسية، الفروع، الكتالوج، الفريق، الحساب.
  - Each tab is an `EmptyState` saying what will live there and "قريباً".
  - الحساب shows the version footer (`الإصدار 0.1.0 · بناء 1`).
  - A dev-only toggle moves between the sign-in and app layouts, so both
    can be reviewed.
- **Config:**
  - `app.config.ts`: name, bundle id, scheme, `version` and
    `runtimeVersion` `0.1.0`.
  - No `updates.url` and no EAS `projectId` (D3: no EAS project yet).
  - Camera and photo permission text is **not** added until a feature
    needs it.
- **Builds:** `eas.json` profiles mirror the Consumer app's, but nothing
  is built.
- **Version:** `src/lib/appVersion.ts` with `JS_BUILD = 1`.
- **Tests:** jest-expo v29, with smoke renders of sign-in and each tab,
  and the no-colour-literals rule copied from the Consumer app.

### P4.0.3 `apps/mobile-delivery` shell

- **Same stack, theme approach and config rules as P4.0.2.** Bundle id
  `com.hawaleak.rider`, scheme `hawaleak-delivery`.
- **Routes:**
  - `(auth)/sign-in`: phone + code form, disabled, with "قريباً".
  - `(app)/index`: an availability switch, **disabled**, with "قريباً".
    Under it, an empty "مهمتك الحالية" (current task) area.
  - `(app)/history`: empty state.
  - `(app)/account`: version footer.
- **Permissions:** **none** in the config. Location during shifts,
  camera and notifications arrive with P8, so no store review question
  is triggered early.
- **Tests:** jest-expo smoke renders.

### P4.0.4 Workspace, CI and docs

- **Workspace:**
  - `pnpm-workspace.yaml` already covers `apps/*` and `packages/*`.
  - One lockfile; no `pnpm-lock.yaml` inside the new apps.
- **Scripts:**
  - `pnpm --filter @hawaleak/mobile-business dev` starts Metro on port
    **8083**.
  - `pnpm --filter @hawaleak/mobile-delivery dev` uses **8084**.
  - 8081 is often taken by another project and 8082 is used for the
    Consumer app.
- **CI (`.github/workflows/ci.yml`):**
  - The package build steps add `@hawaleak/api-client` and
    `@hawaleak/auth-core`.
  - New jobs `test-mobile-business` and `test-mobile-delivery`, or a
    matrix on `test-mobile`, run each app's Jest and typecheck.
  - Docker images and deploys are unchanged.
- **Docs:**
  - `CLAUDE.md` and `AGENTS.md` get the new dev and test commands (kept in
    sync).
  - `docs/architecture/mobile-ecosystem.md` changes the Business and
    Delivery status to **SCAFFOLDED**, and fixes the stale "JS_BUILD now
    5" note.
  - `docs/product/ecosystem-overview.md`: the same status change.
  - The roadmap's P4 and P8 entries link here.

## Acceptance

- Both apps start in the iOS simulator (dev client or Expo Go on SDK 57).
  They render RTL Arabic in the Mada theme and show every placeholder
  screen.
- These pass:
  - `pnpm typecheck`;
  - the Jest suites of both new apps and both new packages;
  - the existing `@hawaleak/mobile` and `@hawaleak/api` suites, unchanged.
- `git diff dev -- apps/mobile apps/api` is empty in every P4.0 PR.
- No placeholder shows invented data.

## Not in P4.0

- The API: `business` or `delivery` token audiences, per-app version
  gates, rider profiles, memberships API changes.
- EAS projects, update channels, store listings, icons and splash art.
- Moving owner mode out of the Consumer app, or moving the Consumer app
  onto the new packages (after the beta).
- Any real feature of P3, P4 or P6–P8.

## Work split and order

P4.0.1 comes first. P4.0.2 and P4.0.3 then run in parallel (disjoint
folders), and P4.0.4 comes last. Implementation is done by Sonnet agents
with the main session reviewing every diff and running the checks.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Expo/RN versions drift between the three apps | Same pinned versions as `apps/mobile`; one lockfile; upgrades done for all three together |
| Metro resolving workspace packages in a monorepo | Follow the Consumer app's `metro.config.js`; packages ship built `dist/` |
| Packages pick up app-specific code | ADR-047 rules above; a review check |
| Disk space on the Mac (Android builds already don't fit) | Only simulator/Expo Go checks; no native builds in P4.0 |
| Shells look "done" and invite feature creep before the Week 13 review | Placeholders say "قريباً"; this plan's "Not in P4.0" list |

## Rollback

Delete the two app folders and the two packages, and revert the CI and
docs changes. Nothing is released, so no user is affected.

## Open before the first store build (not before P4.0)

- Final store names and schemes (D3; the bundle ids are registered with
  Apple), plus icons and splash.
- Google Play app entries for `com.hawaleak.business` and
  `com.hawaleak.rider`.
- EAS projects and update channels for both apps.
- The rider employment model, zones and fees (roadmap open questions 1–2),
  before P7/P8 add real screens.
