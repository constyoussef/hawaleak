# AI Context — Hawaleak Monorepo

Always read this file first, on every task, before touching any code. Do
**not** read the other files under `docs/ai/` by default — only the ones
relevant to the task at hand, per the routing table below.

## What this is

Hawaleak ("حواليك", *around you*) is a **local search engine for Egypt**:
one app to find anything near you, whether that's a venue, a product, a
service or a medicine. It is built on accurate, structured place data that
**place owners keep current**. English and Arabic (RTL) are first-class
locales. Place types: restaurant, cafe, pharmacy, clinic, barbershop, gym.

What users do with it:
- see what's **open now** nearby and call or WhatsApp it
- **search by need** ("where is X sold?"), with **Ask around** to nearby
  places when nothing matches
- **compare** places of a type
- ask nearby **pharmacies whether a medicine is available**
- read **reviews**
- see **live crowd/wait status**, reported from inside a venue for loyalty
  points and verified as physically present (GPS geofence, Wi-Fi SSID or
  QR)

**Live crowd is one feature, not the product.**

Product guardrails (decided):
- delivery is allowed, by [ADR-042](../decisions/ADR-042.md) as superseded in part by [ADR-056](../decisions/ADR-056.md): requests start from businesses, riders are independent, a chosen rider accepts or declines, cash on delivery first. Customer ordering comes later; until then "order" for customers = call, WhatsApp, or a link out
- no medicine sales or prescriptions: pharmacies only answer availability
- never show invented data to users
- launch narrow (one area) before expanding

The full vision, use cases, feature status, market analysis and roadmap
are in [`docs/product/`](../product/README.md). Many features there are
**planned, not built**; check their status before assuming something
exists.

## Current plan (rule)

Work follows [`docs/product/plan-3-months-faqous.md`](../product/plan-3-months-faqous.md)
(Oct 2026 → Jan 2027): the **Faqous pilot**. All pharmacies,
clinics/doctors and restaurants in Faqous are collected on site.

Hawaleak is **three separate mobile apps and a web dashboard** (from
2026-12-16, [ADR-047](../decisions/ADR-047.md), [ADR-060](../decisions/ADR-060.md)):
Hawaleak (consumers; staff field collection is still a mode of it),
Hawaleak Business (owners and their teams), Hawaleak Delivery (riders),
plus the web: platform admin and a separate business-owner dashboard.
Each app has its own colours from its own logo
([ADR-057](../decisions/ADR-057.md)). "One app, three modes"
([ADR-014](../decisions/ADR-014.md)) no longer holds for owners.

- The order of Delivery, Business, BL and consumer work is in
  [ADR-060](../decisions/ADR-060.md); the detail is in
  [`delivery-plan.md`](../plans/delivery-plan.md),
  [`business-plan.md`](../plans/business-plan.md) and
  [`bl-business-location.md`](../plans/bl-business-location.md).
- Pick work from the current sprint in the 3-month plan, or from that order.
- Anything outside it, or listed there under "Not in these 3 months",
  needs explicit approval before starting.
- When a sprint finishes or the plan changes, update that file in the same
  PR.

| Directory | Package Name | Description |
| :--- | :--- | :--- |
| `apps/api` | `@hawaleak/api` | NestJS REST API (Prisma 7 + PostgreSQL) |
| `apps/mobile` | `@hawaleak/mobile` | Hawaleak (consumers): Expo (SDK 57) + expo-router, `src/` layout |
| `apps/mobile-business` | `@hawaleak/mobile-business` | Hawaleak Business (owners and teams), Expo |
| `apps/mobile-delivery` | `@hawaleak/mobile-delivery` | Hawaleak Delivery (riders), Expo; behind the `RIDERS` flag |
| `apps/web/landing` | `@hawaleak/landing` | Next.js public marketing site |
| `apps/web/admin` | `@hawaleak/admin` | Next.js platform-admin panel (staff only; the business-owner dashboard is a separate web app, planned) |
| `packages/types` | `@hawaleak/types` | Shared TS types & enums (zod) |
| `packages/utils` | `@hawaleak/utils` | Shared pure functions |
| `packages/tokens` | `@hawaleak/tokens` | Design tokens (colour, space, radius, type) for mobile and web |
| `packages/ui` | `@hawaleak/ui` | Shared web components on the tokens (web-only) |

## Where to read next

Read extra docs only when relevant — don't load all of them for every task:

- **Architecture / modules / data flow / new dependencies** → [`architecture.md`](./architecture.md)
- **Any UI work (screens, components, colours, copy layout)** → [`docs/design/README.md`](../design/README.md)
- **Behavior changes / validation / new tests** → [`testing-policy.md`](./testing-policy.md)
- **Auth / permissions / PII / crowd-report verification / DB access** → [`security-policy.md`](./security-policy.md); for how sessions, memberships and roles fit together, also [`identity-access.md`](../architecture/identity-access.md)
- **Release / deploy / version bump / production-impacting change** → [`release-policy.md`](./release-policy.md)
- **Code review tasks** → [`code-review.md`](./code-review.md)
- **Unclear domain terms** → [`glossary.md`](./glossary.md)
- **Product scope, features, priorities, "should we build X?"** → [`docs/product/`](../product/README.md) (vision, use cases, feature status, search spec, data-model proposals, market, roadmap)
- **Delivery or Business app work** → [`delivery-plan.md`](../plans/delivery-plan.md), [`business-plan.md`](../plans/business-plan.md)
- **In-app ordering (menu catalog, cart, orders, shop order inbox, order push)** → [`ordering-plan.md`](../plans/ordering-plan.md); decision [ADR-076](../decisions/ADR-076.md) (proposed, amends the [ADR-060](../decisions/ADR-060.md) order once approved)
- **Hawaleak AI (agent, `/ai/*`, `services/ai`, tools, streaming, AI privacy)** → [`docs/architecture/hawaleak-ai/README.md`](../architecture/hawaleak-ai/README.md) (canonical core first); decisions [ADR-064](../decisions/ADR-064.md)–[ADR-074](../decisions/ADR-074.md). Specification only until approved and scheduled in the [ADR-060](../decisions/ADR-060.md) order.
- **Approved product/architecture decisions (ADRs)** → [`docs/decisions/`](../decisions/README.md) — a decision there changes only through a new ADR that supersedes it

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
