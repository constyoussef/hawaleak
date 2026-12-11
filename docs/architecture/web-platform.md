# Web platform

Status: **architecture track, 2026-12-10.** Decisions: ADR-009 (website =
SEO directory, unchanged), ADR-037 (Business Dashboard, built later),
ADR-041 (platform roles). Labels: **EXISTING**, **PROPOSED**,
**FUTURE**, **UNKNOWN**.

Related: [ecosystem overview](../product/ecosystem-overview.md) ·
[identity and access](./identity-access.md) ·
[business platform](./business-platform.md) ·
[security and governance](./security-and-governance.md)

## 1. What exists today

| App | Path / port | What it does | Auth | Status |
| :--- | :--- | :--- | :--- | :--- |
| Landing | `apps/web/landing`, 4701 | Marketing pages: home, about, explore, privacy (`app/[locale]/…`), Arabic and English (next-intl) | None | **EXISTING**; the SEO directory is roadmap M4 |
| Super admin | `apps/web/admin`, 4702 | Admin sections: overview, users, categories, areas, reports, settings (`src/app/[locale]/(admin)/`). Data entry: places, QA (`src/app/[locale]/entry/`). The change log pages are written (M1.4) but not yet merged into `dev` | NextAuth credentials calling `POST /auth/login`; only `ADMIN`/`DATA_ENTRY` | **EXISTING** |
| Owner dashboard | `apps/web/dashboard`, 4703 | 8 routes that only print a title (e.g. "Menu Management Page") | NextAuth calling `/auth/login` | **EXISTING placeholder**, removed in M1.6 (ADR-010; ADR-037 keeps this removal) |

Common to all three:

- **Stack:** Next.js 16, App Router, Tailwind on `@hawaleak/tokens` and
  `@hawaleak/ui` (Quiet Heritage design system, `docs/design/README.md`).
- **Error reporting:** Sentry via `@hawaleak/utils` `sentryOptions()`
  (M1.5).
- **Route protection:** `src/proxy.ts` handles UX redirects only. The
  real checks are `requireRole()` in each section layout and the API's
  guards. The proxy file itself says so.
- **Deployment:** one Docker image per app (`apps/web/*/Dockerfile`), on
  loopback ports behind the host nginx (`docker-compose.yaml`). Build-time
  values come in as compose build args: Mapbox and Sentry.

## 2. Target (PROPOSED)

```mermaid
flowchart LR
  subgraph Public
    L[Landing + SEO directory<br/>hawaleak.com]
  end
  subgraph Platform staff
    A[Super admin<br/>admin domain · aud=admin]
  end
  subgraph Businesses
    BD[Business Dashboard<br/>new app · aud=dashboard]
  end
  L --> API[(API)]
  A --> API
  BD --> API
```

Three separate apps with separate navigation, sessions and audiences.
They are **not merged**: each has a different audience, threat model and
release pace.

### Super admin (extends `apps/web/admin`)

New sections, each tied to a platform permission (ADR-041):

| Section | Permission | Status |
| :--- | :--- | :--- |
| Businesses: suspension, archive, hide (panel on the place page; no business list yet) | `business.suspend`, `business.archive` | **EXISTING** (P2.7); a list and `business.review` are **PROPOSED** |
| Claims and drafts queue ("Reviews"): evidence viewer, phone check, approve/reject/more info, conflicts side by side | `claims.review` | **EXISTING** (P2.7, ADR-043) |
| Ownership disputes and transfers ("Transfers") | `transfers.decide` (ADMIN) | **EXISTING** (P2.9) |
| Moderation: reports, hidden content | `moderation.*` | **FUTURE** (reports arrive with roadmap M2/M3) |
| Audit log viewer | `audit.read` | **PROPOSED** |
| Capability templates per category | `categories.manage` | **PROPOSED** (ADR-046) |
| Staff accounts and platform roles | `staff.manage` | **EXISTING** in part (`/users`); roles **PROPOSED** |
| Delivery operations: riders, verification, live tasks | `delivery.ops` | **FUTURE** |

The admin keeps its existing rule: navigation follows role, and the API
re-checks every call.

### Business Dashboard (new app, built later, ADR-037)

- A new Next.js app, written from scratch. The placeholder goes in M1.6,
  so nothing is inherited.
- **UNKNOWN:** its path (`apps/web/business` suggested) and domain
  (e.g. `business.hawaleak.com`).
- Signs in with the same identity as the Business app (phone + password
  or OTP), with audience `dashboard`. Platform staff can't use it with
  their platform role; they need a membership like anyone else.
- A business switcher; the business id is in every URL
  (`/[locale]/b/[businessId]/…`).
- Sections mirror the Business app: profile, branches, catalog (bulk
  editing first), offers, team, insights, and orders when ordering
  exists.
- **Hard boundary:** no code path from the dashboard reaches admin
  endpoints. It shares `@hawaleak/ui`, `@hawaleak/tokens`,
  `@hawaleak/types` and `api-client`; it shares nothing from
  `apps/web/admin`.

### Landing / website

Unchanged by this track except:

- business pages can later show the catalog and prices (public data
  only);
- "Order in the app" links appear once ordering exists.

The SEO directory stays roadmap M4.

## 3. What web shares with mobile

| Shared | Not shared |
| :--- | :--- |
| `@hawaleak/types` (contracts), `@hawaleak/tokens` (design values), `@hawaleak/utils`, the proposed `api-client` (fetch-based, works in both) | UI components (`@hawaleak/ui` is web-only), navigation, sessions storage (NextAuth vs secure store) |

## 4. Deployment and environment

- One container per web app, as today. Adding the Business Dashboard
  means:
  - a new compose service and port (**PROPOSED** 4704);
  - an nginx server block, a DNS name and a Sentry project.
- Environment:
  - runtime secrets in each app's `.env` (`AUTH_SECRET`, `API_URL`);
  - public build-time values (`NEXT_PUBLIC_*`) as compose build args
    from the root `.env`, as with Mapbox and Sentry today
    (`deploy/vps/RUNBOOK.md`).
- Each web app gets its own `AUTH_SECRET`, so a session from one app is
  never accepted by another.
