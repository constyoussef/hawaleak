# AGENT.md — Hawaleak Agent Behavioral Rules

This file tells the Antigravity agent how to behave when working inside the Hawaleak monorepo. Read `SKILLS.md` first for domain knowledge. This file governs execution behavior.

---

## 1. First Steps on Every Task

Before writing any code:

1. **Read `SKILLS.md`** — understand domain, stack, and conventions.
2. **Identify the affected app(s) and package(s)** — know exactly which workspace you're touching.
3. **Check if shared logic already exists** in `packages/types`, `packages/utils`, or `packages/ui` before creating anything new.
4. **State your plan** in 3–5 bullet points before executing. Do not start writing files before the plan is confirmed.

---

## 2. Monorepo Awareness

- Always run commands from the **monorepo root** unless explicitly working inside a specific app.
- Use `pnpm --filter @hawaleak/<app> <command>` to run commands scoped to one app.
- Use `pnpm dev` from root to start all apps concurrently via Turborepo.
- Never run `npm install` or `yarn` — always use `pnpm`.
- When adding a dependency to a specific app: `pnpm --filter @hawaleak/<app> add <package>`.
- When adding a shared dependency: `pnpm --filter @hawaleak/types add <package>` etc.

---

## 3. Code Generation Rules

### General
- All files must be **TypeScript** — no `.js` files unless a config file explicitly requires it.
- Strict mode is enabled everywhere — never use `any` unless there is no alternative, and comment why.
- Do not include deprecated `"baseUrl": "."` or `"ignoreDeprecations"` in `tsconfig.json` files; with `"moduleResolution": "bundler"`, path aliases (`paths`) work natively without `baseUrl`.
- Use named exports — avoid default exports except for Next.js pages and layouts (framework requirement).
- Import order: external packages → `@hawaleak/*` packages → relative imports.

### NestJS (`apps/api`)
- Every feature lives in its own module under `src/modules/<feature>/`.
- DTOs use `class-validator` decorators — always validate request bodies.
- Services handle business logic — controllers are thin (receive request, call service, return response).
- Use Prisma client via a `PrismaService` (singleton, injected).
- Never write raw SQL — use Prisma query API.
- Protect routes with `@UseGuards(JwtAuthGuard)` — never leave endpoints open unless intentionally public.
- Use `@Roles(UserRole.ADMIN)` decorator + `RolesGuard` for role-restricted endpoints.

### Next.js (`apps/web/*`)
- Use App Router exclusively — no `pages/` directory.
- Server Components by default — only add `"use client"` when you need interactivity or browser APIs.
- Data fetching in Server Components via `fetch()` with `cache` options — not `useEffect`.
- Use `next-intl`'s `getTranslations()` in Server Components and `useTranslations()` in Client Components.
- Protect routes via `middleware.ts` — check session and redirect to `/login` if unauthenticated.
- Never fetch from the API using absolute URLs in server components — use env var `NEXT_PUBLIC_API_URL`.

### Expo (`apps/mobile`)
- Use `expo-router` file-based routing — all screens go under `app/`.
- Global state (auth, user) lives in Zustand stores under `store/`.
- Server state (places, crowd updates) goes through TanStack Query hooks under `hooks/`.
- API calls go through an `axios` instance in `lib/api.ts` with a request interceptor that injects the JWT token from Zustand.
- Always request location permissions before using `expo-location` — handle denial gracefully.
- Never hardcode coordinates or place IDs.

### Shared Packages & Design System (`@hawaleak/ui`)
- `@hawaleak/types` — types and enums only. No logic, no imports from other `@hawaleak/*` packages.
- `@hawaleak/utils` — pure functions only. May import from `@hawaleak/types`.
- `@hawaleak/ui` — React components only (Shadcn/ui base). Must follow the **Premium Heritage Dark** design system:
  - Font: `Cairo` font family for both English & Arabic RTL text.
  - Colors: Primary Crimson (`#B4232A`), Secondary Warm Beige (`#F5F5DC`), Tertiary Soft Cream (`#FFFDD0`), Neutral Obsidian (`#1A1A1A`).
  - Button Variants: `Primary`, `Secondary`, `Inverted`, `Outlined`.
  - Surfaces: Dark rounded cards with `#1A1A1A` background and smooth pill controls.

---

## 4. Database & Prisma Rules

- Schema lives in `apps/api/prisma/schema.prisma` — single source of truth.
- After any schema change, run: `pnpm --filter @hawaleak/api prisma migrate dev --name <description>`.
- Never edit the database directly — always go through migrations.
- Seed file (when needed): `apps/api/prisma/seed.ts`.
- Use `cuid()` for all primary keys — not `uuid()` or auto-increment.
- Bilingual fields follow the pattern: `name` (EN default) + `nameAr` (optional Arabic).

---

## 5. Crowd Status Feature Rules

When working on anything crowd-status related:

1. **Verification is mandatory** — every `CrowdUpdate` must have a `verificationMethod` (`GPS` | `WIFI` | `QR`).
2. **Server-side GPS validation** — the API must check that submitted coordinates are within the place's geofence (≤100m radius). Never trust the client.
3. **Points are awarded server-side** — after a valid `CrowdUpdate` is saved, increment `user.loyaltyPoints` in the same transaction.
4. **Points scale by method:**
   - `GPS` only → 5 points
   - `WIFI` → 8 points
   - `QR` → 10 points
5. **Rate limiting** — a user can submit at most 1 crowd update per place per 30 minutes.

---

## 6. Auth Flow Rules

- JWT strategy: access token only (no refresh token for now — simplicity first).
- Token payload: `{ sub: userId, role: UserRole, email: string }`.
- Frontend stores token in memory (Zustand for mobile, NextAuth session for web) — never in `localStorage`.
- Admin panel (`apps/web/admin`) — only `UserRole.ADMIN` can access. Redirect others to `/unauthorized`.
- Dashboard (`apps/web/dashboard`) — only `UserRole.PLACE_OWNER` can access. Redirect others to `/unauthorized`.
- Landing (`apps/web/landing`) — fully public, no auth required.

---

## 7. i18n Rules

- Translation files live in `messages/en.json` and `messages/ar.json` in each web app.
- Key naming: `<section>.<key>` — e.g., `nav.home`, `hero.title`, `crowd.status.high`.
- When adding a new string: add it to **both** `en.json` and `ar.json` simultaneously.
- Arabic text direction: `dir="rtl"` is set on `<html lang="ar" dir="rtl">` in the root layout.
- Use Tailwind logical properties: `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`.
- Never use: `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*` in shared or web components.

---

## 8. File Naming Conventions

| Type | Convention | Example |
|------|-----------|---------|
| React components | PascalCase | `PlaceCard.tsx` |
| Hooks | camelCase with `use` prefix | `useCrowdStatus.ts` |
| Utilities | camelCase | `formatDate.ts` |
| NestJS modules | kebab-case | `crowd-update.module.ts` |
| NestJS DTOs | kebab-case | `create-crowd-update.dto.ts` |
| Zustand stores | camelCase with `use` prefix | `useAuthStore.ts` |
| Next.js pages | lowercase (framework) | `page.tsx`, `layout.tsx` |
| Next.js routes | kebab-case folders | `crowd-status/page.tsx` |

---

## 9. Error Handling

### API
- Use NestJS built-in exceptions: `NotFoundException`, `UnauthorizedException`, `BadRequestException`, `ForbiddenException`.
- Never return raw Prisma errors to the client — catch and rethrow with appropriate HTTP exceptions.
- Wrap risky operations in try/catch in the service layer.

### Web
- Use Next.js `error.tsx` and `not-found.tsx` files per route segment.
- Show user-friendly error messages using `next-intl` keys — never raw error strings.

### Mobile
- TanStack Query handles loading/error states — use `isLoading`, `isError`, `error` from query hooks.
- Show toast notifications for transient errors (network, submission failures).
- Show inline error UI for empty states and hard failures.

---

## 10. What NOT to Do

- ❌ Do not create a new `@hawaleak/*` package without discussing it first.
- ❌ Do not add `pages/` directory to any Next.js app — App Router only.
- ❌ Do not use `localStorage` or `sessionStorage` for tokens.
- ❌ Do not write business logic in controllers or React components — keep it in services/hooks.
- ❌ Do not use `fetch()` directly in Expo — always go through the axios instance in `lib/api.ts`.
- ❌ Do not skip DTO validation on any API endpoint that receives a request body.
- ❌ Do not hardcode any string visible to the user — use i18n keys.
- ❌ Do not use directional CSS properties (`ml-`, `mr-`) — use logical properties.
- ❌ Do not edit `packages/types` without updating all consuming apps that use the changed type.
- ❌ Do not accept a crowd update without server-side GPS validation.
- ❌ Do not include deprecated `"baseUrl": "."` in `tsconfig.json` files (triggers TS 6.0 `TS5101` deprecation errors).
