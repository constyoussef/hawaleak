# AI Context — Hawaleak Monorepo

Always read this file first, on every task, before touching any code. Do
**not** read the other files under `docs/ai/` by default — only the ones
relevant to the task at hand, per the routing table below.

## What this is

Hawaleak is a place-discovery platform for Egypt: users find nearby cafes,
restaurants, pharmacies, barbershops and supermarkets, and report **live
crowd status** from inside a venue in exchange for loyalty points. Reports
are verified as physically-present via GPS geofence, WiFi SSID match or QR
scan. English and Arabic (RTL) are first-class locales.

| Directory | Package Name | Description |
| :--- | :--- | :--- |
| `apps/api` | `@hawaleak/api` | NestJS REST API (Prisma 7 + PostgreSQL) |
| `apps/mobile` | `@hawaleak/mobile` | Expo (SDK 57) + expo-router mobile app, `src/` layout |
| `apps/web/landing` | `@hawaleak/landing` | Next.js public marketing site |
| `apps/web/admin` | `@hawaleak/admin` | Next.js super-admin panel |
| `apps/web/dashboard` | `@hawaleak/dashboard` | Next.js place-owner dashboard |
| `packages/types` | `@hawaleak/types` | Shared TS types & enums (zod) |
| `packages/utils` | `@hawaleak/utils` | Shared pure functions |
| `packages/ui` | `@hawaleak/ui` | Shared Shadcn components (web-only) |

## Where to read next

Read extra docs only when relevant — don't load all of them for every task:

- **Architecture / modules / data flow / new dependencies** → [`architecture.md`](./architecture.md)
- **Behavior changes / validation / new tests** → [`testing-policy.md`](./testing-policy.md)
- **Auth / permissions / PII / crowd-report verification / DB access** → [`security-policy.md`](./security-policy.md)
- **Release / deploy / version bump / production-impacting change** → [`release-policy.md`](./release-policy.md)
- **Code review tasks** → [`code-review.md`](./code-review.md)
- **Unclear domain terms** → [`glossary.md`](./glossary.md)

## Rules that apply to every task, regardless of category

1. **Jest v29 everywhere.** `apps/api` and `apps/mobile` stay on
   `jest@^29.7.0` / `@types/jest@^29.5.14` — `ts-jest` v29 and `jest-expo`
   require it. Do not upgrade Jest to v30.
2. **One lockfile.** Never let a `pnpm-lock.yaml` exist inside a
   sub-package. Only the root lockfile is real.
3. **pnpm only.** Never `npm` or `yarn`. Scoped commands via
   `pnpm --filter @hawaleak/<pkg> <command>` from the repo root.
4. **Branching.** `main` is production, `dev` is the integration branch.
   Feature work targets `dev`. `main` is never pushed to directly — it's
   blocked by a pre-push hook — and only takes changes via a `dev` → `main`
   PR gated by `.github/CODEOWNERS` review.
5. **Verify empirically, not just by typechecking.** A passing
   `tsc --noEmit` or a green test suite is necessary but not sufficient for
   anything integration-shaped (API contracts, DB migrations, geofence
   logic). Prefer curl-testing a running server, inspecting an actual built
   artifact, etc. If you genuinely can't verify something live, say so
   plainly instead of claiming it works.
6. **Docs follow the code.** Any change to user-visible behaviour or an API
   contract updates the translation keys in `messages/en.json` **and**
   `messages/ar.json` in the same PR — no hardcoded user-facing strings,
   ever. Pure refactors with no behaviour change are exempt, and the PR
   says so.
7. **Server-side verification is mandatory.** Crowd-report GPS coordinates
   are always validated on the server against the place's geofence — never
   trusted from the client. Points are awarded server-side.

## If a task conflicts with a documented rule

If what's being asked would change something documented as a rule or
contract in one of the linked files above (an architectural pattern, a
security boundary, a release-safety check, a testing convention) — stop,
explain the conflict and its consequences to the user, and get explicit
approval before proceeding. Don't silently work around an established
contract.
