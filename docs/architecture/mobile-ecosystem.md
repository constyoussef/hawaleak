# Mobile ecosystem

Status: **architecture track, 2026-12-10.** Decisions: ADR-036 (separate
Business app), ADR-042 (Delivery app), ADR-047 (independent apps, small
shared packages, proposed). Labels: **EXISTING**, **PROPOSED**,
**FUTURE**, **UNKNOWN**.

Related: [ecosystem overview](../product/ecosystem-overview.md) ·
[identity and access](./identity-access.md) ·
[business platform](./business-platform.md) ·
[delivery platform](./delivery-platform.md) · [web platform](./web-platform.md)

## 1. What exists today

**EXISTING** (`apps/mobile`, package `@hawaleak/mobile`):

- **Stack:** Expo SDK 57, expo-router (file routes under `src/app/`),
  zustand stores (`src/store/`), TanStack Query hooks (`src/hooks/`).
- **One app, three modes** (ADR-014):
  - consumer tabs: `src/app/(tabs)/` with home, map, saved, profile;
  - collector staff mode: `src/app/staff/`;
  - owner mode: `src/app/owner/` (also the claim and add-business flows,
    P2.8, behind the API's `ONLINE_CLAIMS` flag).
- **Identity in the app:** `com.hawaleak.app` (iOS and Android) and the
  scheme `hawaleak` (`app.config.ts`).
- **Builds:** `eas.json` profiles `development`, `preview` and
  `production`, each on its own update channel. `production` sets
  `EXPO_PUBLIC_API_URL=https://api.hawaleak.com`.
- **OTA updates:**
  - `pnpm --filter @hawaleak/mobile ota:production` runs
    `scripts/ota-publish.mjs`.
  - `JS_BUILD` in `src/lib/appVersion.ts` (now 5) is bumped every
    release, and `ota-builds.json` records it.
  - `runtimeVersion` is the native app version.
- **Version gate:** every request sends
  `X-App-Version: <native>+<JS_BUILD>`. The API answers 426 below
  `MIN_APP_JS_BUILD` (M1.1, ADR-034). Since phase 0 the minimum is per
  app, chosen by the `X-Client-App` header (`business`, `delivery`,
  otherwise consumer): `MIN_APP_JS_BUILD_CONSUMER`, `_BUSINESS`,
  `_DELIVERY`. The old `MIN_APP_JS_BUILD` is the consumer minimum when
  `_CONSUMER` is unset.
- **Tokens:** the OS secure store (`expo-secure-store`).
- **Shared packages used:** `@hawaleak/types` (types + zod) and
  `@hawaleak/tokens`. `@hawaleak/ui` is web-only.
- **CI:** the `test-mobile` job in `.github/workflows/ci.yml` runs Jest
  (pinned v29).

## 2. Target: three independent apps (PROPOSED)

```mermaid
flowchart TB
  subgraph apps
    C[apps/mobile<br/>Hawaleak Consumer]
    B[apps/mobile-business<br/>Hawaleak Business]
    D[apps/mobile-delivery<br/>Hawaleak Delivery]
  end
  subgraph packages
    T[types]
    TK[tokens]
    U[utils]
    AC[api-client · new]
    AU[auth-core · new]
  end
  C --> T & TK & U & AC & AU
  B --> T & TK & U & AC & AU
  D --> T & TK & U & AC & AU
  AC --> T
  AU --> T
```

The paths follow today's convention (`apps/mobile`); the brief's
`mobile-business` and `mobile-delivery` fit it. The Consumer app keeps its
path and bundle id, so installed apps and OTA channels are unaffected.

| App | Path | Bundle id (PROPOSED) | Users | Status |
| :--- | :--- | :--- | :--- | :--- |
| Consumer | `apps/mobile` | `com.hawaleak.app` (unchanged) | Everyone | **EXISTING** |
| Business | `apps/mobile-business` | `com.hawaleak.business` | Owners, staff | **PROPOSED** |
| Delivery | `apps/mobile-delivery` | `com.hawaleak.rider` | Riders | **FUTURE** |

**UNKNOWN:** final store names and bundle ids. They're hard to change
once published, so they need deciding before the first store build.

## 3. What each app owns

Each app owns, and never shares:

- its entry point and navigation (expo-router tree);
- screens and app state (zustand stores, query keys);
- native permissions:
  - Consumer: location while in use;
  - Business: camera and photos;
  - Delivery: location during shifts, camera, notifications;
- `app.config.ts`, `eas.json`, EAS project, update channels, icons,
  splash;
- release lifecycle, version and `JS_BUILD`, test suite.

## 4. Shared packages: rules

| Package | Contents | Status | Rule |
| :--- | :--- | :--- | :--- |
| `@hawaleak/types` | DTO types and zod schemas | **EXISTING** | API contracts only; no app logic |
| `@hawaleak/tokens` | Colours, spacing, radius, type | **EXISTING** | Design values only |
| `@hawaleak/utils` | Pure functions (`formatDate`, `scrubEvent`, …) | **EXISTING** | No React, no I/O |
| `@hawaleak/api-client` | Typed fetch wrapper: base URL, `X-App-Version`, auth header, refresh flow, error mapping | **PROPOSED** | Created when the second app needs it. Today's `apps/mobile/src/lib/api.ts` is the seed |
| `@hawaleak/auth-core` | Token storage interface, refresh/rotation logic, session state machine | **PROPOSED** | No UI; each app supplies its own screens |
| `@hawaleak/ui` | Web components | **EXISTING** | Stays web-only (ADR-047) |

Dependency direction: apps → packages; `api-client`/`auth-core` →
`types`; never package → app, never app → app. **Not shared:** screens,
navigation, stores, feature hooks. A shared React Native UI package is
**FUTURE**, only once two apps repeat the same components (ADR-047).
Shared config (`tsconfig.base.json`, Jest setup) stays at the root, as
today.

## 5. API integration and authentication

- Every app talks only to the one API, through `api-client`.
- Each app has its own token **audience**: `consumer`, `business` or
  `delivery` ([identity and access](./identity-access.md#5-sessions-existing-adr-045)).
- **Consumer:** browsing needs no token. The phone OTP sign-in happens
  only at checkout (ADR-039).
- **Business:** the phone sign-in replaces today's owner login. A
  business switcher lists the user's memberships, and the current
  business is part of each request URL.
- **Delivery:** phone + OTP sign-in. The app works only for an `ACTIVE`
  rider.
- **The version gate is per app (built in phase 0).** The API picks the
  app from the existing `X-Client-App` header (no client change; the
  `X-App-Version` format is unchanged), and the minimum is set per app
  (`MIN_APP_JS_BUILD_CONSUMER`, `…_BUSINESS`, `…_DELIVERY`). No header
  means "consumer" (ADR-034).

## 6. Moving owners from owner mode (PROPOSED)

1. The Business app ships with the owner features (hours, contacts,
   photos, open/closed, doctors' fees) on the new membership API.
2. Owner mode in the Consumer app shows a banner: "the business app is
   here", with store links.
3. Once usage of the old owner endpoints drops, owner mode is removed in
   an announced Consumer release. Old owner endpoints stay until the
   version gate passes that release.

## 7. Build and release

| Concern | Per app |
| :--- | :--- |
| EAS project and credentials | One each. **UNKNOWN:** same Expo account |
| Profiles | `development`, `preview`, `production`, as today |
| Update channels | One set per app. An OTA for one app never reaches another |
| OTA script | `ota-publish.mjs` generalised to take the app name; `ota-builds.json` per app |
| Versioning | Independent native version + `JS_BUILD` per app |
| CI | One Jest job per app; Turborepo runs only affected apps |
| Native build | Business and Delivery need their first store builds. Roadmap M5 plans one Consumer native build; they can share timing, not binaries |

Turborepo (`turbo.json`) already caches `build`, `lint` and `typecheck`
per package. The new apps need no change there beyond their own
`package.json` scripts.

## 8. Testing

- Each app: Jest (v29) unit tests for stores, hooks and helpers, as
  `apps/mobile` does today.
- `api-client` and `auth-core`: their own tests, including token refresh
  races and expiry.
- Contract tests: zod schemas in `@hawaleak/types` validated against real
  API responses in API e2e tests.
- Manual device checks on real phones before each store build. RTL
  Arabic is a first-class locale in every app.
