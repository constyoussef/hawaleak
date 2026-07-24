# CLAUDE.md — Hawaleak Project Context

This file is auto-loaded by Claude Code and Antigravity at the start of every session. It gives the AI a complete picture of the project so it can work without repeated explanation.

---

## What is Hawaleak?

A place-discovery platform for Egypt. Users find nearby cafes, restaurants, pharmacies, barbershops, and supermarkets — and can report live crowd status from inside the venue in exchange for loyalty points. The verification system ensures reports are only submitted by people who are physically present (GPS geofence, WiFi SSID match, or QR scan).

**Supported languages:** English and Arabic (RTL).

---

## Read These First

Before touching any code, read the companion files in this order:

1. `SKILLS.md` — domain model, stack decisions, conventions, hard rules
2. `AGENT.md` — how to execute tasks, what to never do

---

## Monorepo at a Glance

```
root/                          # pnpm + Turborepo
├── apps/
│   ├── api/                   # @hawaleak/api     — NestJS, Prisma, PostgreSQL
│   ├── mobile/                # @hawaleak/mobile  — Expo, Mapbox, expo-router
│   └── web/
│       ├── landing/           # @hawaleak/landing — Next.js 15, public site
│       ├── admin/             # @hawaleak/admin   — Next.js 16, super-admin
│       └── dashboard/         # @hawaleak/dashboard — Next.js 16, place-owner
├── packages/
│   ├── types/                 # @hawaleak/types   — shared TS types & enums
│   ├── utils/                 # @hawaleak/utils   — shared pure functions
│   └── ui/                    # @hawaleak/ui      — shared Shadcn components
├── CLAUDE.md                  ← you are here
├── SKILLS.md
├── AGENT.md
└── README.md
```

---

## Core Domain Concepts

### PlaceType
`RESTAURANT` | `CAFE` | `PHARMACY` | `BARBERSHOP` | `SUPERMARKET`

Each type unlocks different dashboard sections. See the feature matrix in `SKILLS.md §3`.

### UserRole
`USER` (mobile app) | `PLACE_OWNER` (dashboard) | `ADMIN` (admin panel)

### CrowdStatus
`LOW` | `MODERATE` | `HIGH` — reported by users physically present in a place.

### Verification methods (for crowd updates)
`GPS` (geofence ≤100m) → 5pts | `WIFI` (SSID match) → 8pts | `QR` (scan in-venue) → 10pts

---

## Key Technical Decisions

| Decision | Choice |
|----------|--------|
| Monorepo tooling | pnpm workspaces + Turborepo |
| Backend | NestJS + Prisma + PostgreSQL |
| Web framework | Next.js 15 App Router |
| Mobile | Expo + expo-router + Mapbox |
| Auth | Passport.js + JWT (API) / Auth.js v5 (web) |
| UI | Shadcn/ui + Tailwind CSS |
| i18n | next-intl (en + ar, RTL) |
| State (mobile) | Zustand (auth) + TanStack Query (server state) |
| HTTP (mobile) | axios with JWT interceptor |

---

## Most Important Rules

1. **All shared code lives in `packages/`** — never duplicate between apps.
2. **Server-side GPS validation is mandatory** — never trust client coordinates alone.
3. **No hardcoded user-facing strings** — always use `next-intl` translation keys.
4. **No directional CSS** (`ml-`, `mr-`, `pl-`, `pr-`) — use Tailwind logical properties.
5. **Dashboard routes are gated by `place.type`** — don't render pages that don't belong to the place type.
6. **Tokens stay in memory** — never `localStorage` or `sessionStorage`.
7. **Use `pnpm` only** — never `npm` or `yarn`.
8. **TypeScript 6.0 tsconfig rule** — do not include `"baseUrl": "."` or `"ignoreDeprecations"` in `tsconfig.json` files; path aliases (`paths`) work natively with `"moduleResolution": "bundler"`.

---

## Common Commands

```bash
# Start everything
pnpm dev

# Run a command in one app
pnpm --filter @hawaleak/api <command>
pnpm --filter @hawaleak/dashboard <command>

# Add a dependency to one app
pnpm --filter @hawaleak/mobile add <package>

# Type check all packages
pnpm typecheck

# Build all
pnpm build

# Prisma
pnpm --filter @hawaleak/api prisma migrate dev --name <description>
pnpm --filter @hawaleak/api prisma studio
pnpm --filter @hawaleak/api prisma generate
```

---

## Where Things Live

| What you want to change | Where to look |
|-------------------------|---------------|
| Database schema | `apps/api/prisma/schema.prisma` |
| API endpoint | `apps/api/src/modules/<feature>/` |
| Shared types / enums | `packages/types/src/` |
| Shared utility function | `packages/utils/src/` |
| Shared UI component | `packages/ui/src/` |
| Landing page | `apps/web/landing/app/[locale]/` |
| Super-admin page | `apps/web/admin/app/` |
| Place-owner dashboard | `apps/web/dashboard/app/[placeId]/` |
| Dashboard sidebar nav | `apps/web/dashboard/lib/nav.ts` |
| Mobile screens | `apps/mobile/app/` |
| Mobile global state | `apps/mobile/store/` |
| Mobile API hooks | `apps/mobile/hooks/` |
| Mobile axios instance | `apps/mobile/lib/api.ts` |
| Translation strings (EN) | `messages/en.json` in each web app |
| Translation strings (AR) | `messages/ar.json` in each web app |
